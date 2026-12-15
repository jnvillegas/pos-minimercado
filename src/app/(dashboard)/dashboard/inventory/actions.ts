"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { Json } from "@/lib/supabase/database.types"
import {
  productSchema,
  categorySchema,
  stockAdjustmentSchema,
  ProductInput,
  SpreadsheetProductRow,
} from "@/lib/validations/product"

const OPTIONAL_PRODUCT_COLUMNS = ["supplier_id", "sale_unit"] as const

function normalizeProductName(value: string): string {
  return value.trim().replace(/\s+/g, " ")
}

function normalizeBarcode(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

function barcodesMatch(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase()
  const normB = b.trim().toLowerCase()
  if (normA === normB) return true

  // Match numeric barcodes ignoring leading zero differences (e.g. UPC vs EAN-13)
  if (/^\d+$/.test(normA) && /^\d+$/.test(normB)) {
    const strippedA = normA.replace(/^0+/, "")
    const strippedB = normB.replace(/^0+/, "")
    return strippedA !== "" && strippedA === strippedB
  }

  return false
}

async function findDuplicateActiveProduct(
  supabase: Awaited<ReturnType<typeof createClient>>,
  businessId: string,
  name: string,
  barcode: string | null,
  excludeProductIds: string[] = []
): Promise<string | null> {
  const { data: activeProducts } = await supabase
    .from("products")
    .select("id, name, barcode")
    .eq("business_id", businessId)
    .eq("is_active", true)
    .limit(2000)

  if (!activeProducts) return null

  const normalizedTargetName = normalizeProductName(name).toLowerCase()
  const excluded = new Set(excludeProductIds)

  for (const existing of activeProducts) {
    if (excluded.has(existing.id)) continue

    if (barcode && existing.barcode && barcodesMatch(existing.barcode, barcode)) {
      return `Ya existe un producto activo con ese código de barras ("${existing.name}").`
    }

    if (normalizeProductName(existing.name).toLowerCase() === normalizedTargetName) {
      return `Ya existe un producto activo llamado "${existing.name}" en este comercio.`
    }
  }

  return null
}

async function executeWithOptionalColumnFallback<T>(
  initialPayload: Record<string, unknown>,
  runQuery: (
    payload: Record<string, unknown>
  ) => Promise<{ data: T; error: { message?: string; code?: string } | null }>
): Promise<{ data: T; error: { message?: string; code?: string } | null }> {
  let payload = { ...initialPayload }
  let result = await runQuery(payload)

  for (
    let attempt = 0;
    attempt < OPTIONAL_PRODUCT_COLUMNS.length && result.error;
    attempt++
  ) {
    const errorMessage = result.error.message || ""
    const missingCols = OPTIONAL_PRODUCT_COLUMNS.filter(
      (col) => col in payload && errorMessage.includes(col)
    )
    if (missingCols.length === 0) break

    const nextPayload = { ...payload }
    for (const col of missingCols) {
      delete nextPayload[col]
    }
    payload = nextPayload
    result = await runQuery(payload)
  }

  return result
}

export async function createProductAction(input: ProductInput, businessId: string) {
  const parsed = productSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Datos inválidos" }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: "No autenticado" }
  }

  const normalizedName = normalizeProductName(parsed.data.name)
  const barcode = normalizeBarcode(parsed.data.barcode)

  const duplicateError = await findDuplicateActiveProduct(
    supabase,
    businessId,
    normalizedName,
    barcode
  )
  if (duplicateError) {
    return { error: duplicateError }
  }

  const productData: Record<string, unknown> = {
    business_id: businessId,
    name: normalizedName,
    barcode,
    category_id: parsed.data.category_id || null,
    supplier_id: parsed.data.supplier_id || null,
    sale_unit: parsed.data.sale_unit || "unit",
    cost_price: parsed.data.cost_price,
    sale_price: parsed.data.sale_price,
    stock: parsed.data.stock,
    min_stock: parsed.data.min_stock,
    image_url: parsed.data.image_url || null,
    is_active: parsed.data.is_active,
  }

  // If barcode provided, check if a soft-deleted product exists with this barcode
  if (barcode) {
    const { data: existingInactive } = await supabase
      .from("products")
      .select("id")
      .eq("business_id", businessId)
      .eq("barcode", barcode)
      .eq("is_active", false)
      .maybeSingle()

    if (existingInactive) {
      // Reactivate and update with new details
      const { data, error } = await executeWithOptionalColumnFallback(
        productData,
        async (payload) =>
          supabase
            .from("products")
            .update({
              ...payload,
              is_active: true,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existingInactive.id)
            .select()
            .single()
      )

      if (error) {
        if (error.code === "23505") {
          return { error: "Ya existe un producto activo con ese nombre o código de barras en este comercio" }
        }
        return { error: error.message || "Error al reactivar el producto" }
      }

      revalidatePath("/dashboard/inventory")
      revalidatePath("/dashboard/pos")
      return { success: true, data }
    }
  }

  const { data, error } = await executeWithOptionalColumnFallback(
    productData,
    async (payload) =>
      supabase
        .from("products")
        .insert(payload)
        .select()
        .single()
  )

  if (error) {
    if (error.code === "23505") {
      return { error: "Ya existe un producto activo con ese nombre o código de barras en este comercio" }
    }
    return { error: error.message || "Error al crear el producto" }
  }

  revalidatePath("/dashboard/inventory")
  revalidatePath("/dashboard/pos")
  return { success: true, data }
}

export async function updateProductAction(
  productId: string,
  input: ProductInput,
  businessId: string
) {
  const parsed = productSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Datos inválidos" }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: "No autenticado" }
  }

  const normalizedName = normalizeProductName(parsed.data.name)
  const barcode = normalizeBarcode(parsed.data.barcode)

  const duplicateError = await findDuplicateActiveProduct(
    supabase,
    businessId,
    normalizedName,
    barcode,
    [productId]
  )
  if (duplicateError) {
    return { error: duplicateError }
  }

  const updateData: Record<string, unknown> = {
    name: normalizedName,
    barcode,
    category_id: parsed.data.category_id || null,
    supplier_id: parsed.data.supplier_id || null,
    sale_unit: parsed.data.sale_unit || "unit",
    cost_price: parsed.data.cost_price,
    sale_price: parsed.data.sale_price,
    stock: parsed.data.stock,
    min_stock: parsed.data.min_stock,
    image_url: parsed.data.image_url || null,
    is_active: parsed.data.is_active,
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await executeWithOptionalColumnFallback(
    updateData,
    async (payload) =>
      supabase
        .from("products")
        .update(payload)
        .eq("id", productId)
        .eq("business_id", businessId)
        .select()
        .single()
  )

  if (error) {
    if (error.code === "23505") {
      return { error: "Ya existe otro producto activo con ese nombre o código de barras" }
    }
    return { error: error.message || "Error al actualizar el producto" }
  }

  revalidatePath("/dashboard/inventory")
  revalidatePath("/dashboard/pos")
  return { success: true, data }
}

export async function deleteProductAction(productId: string, businessId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: "No autenticado" }
  }

  // Check if product has any sales history
  const { count } = await supabase
    .from("sale_items")
    .select("id", { count: "exact", head: true })
    .eq("product_id", productId)

  if (!count || count === 0) {
    // Zero sales: Hard delete cleanly to free the barcode and clear test items
    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId)
      .eq("business_id", businessId)

    if (error) {
      return { error: error.message || "Error al eliminar el producto" }
    }
  } else {
    // Has sales history: Soft delete to preserve ticket integrity
    const { error } = await supabase
      .from("products")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", productId)
      .eq("business_id", businessId)

    if (error) {
      return { error: error.message || "Error al archivar el producto" }
    }
  }

  revalidatePath("/dashboard/inventory")
  revalidatePath("/dashboard/pos")
  return { success: true }
}

export async function createCategoryAction(name: string, businessId: string) {
  const parsed = categorySchema.safeParse({ name })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Nombre inválido" }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: "No autenticado" }
  }

  const { data, error } = await supabase
    .from("categories")
    .insert({
      business_id: businessId,
      name: parsed.data.name,
    })
    .select()
    .single()

  if (error) {
    if (error.code === "23505") {
      return { error: "Ya existe una categoría con ese nombre" }
    }
    return { error: error.message || "Error al crear la categoría" }
  }

  revalidatePath("/dashboard/inventory")
  revalidatePath("/dashboard/pos")
  return { success: true, data }
}

export async function adjustStockAction(productId: string, delta: number, reason: string = "manual_adjustment") {
  const parsed = stockAdjustmentSchema.safeParse({ productId, delta, reason })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Ajuste inválido" }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: "No autenticado" }
  }

  const { data, error } = await supabase.rpc("adjust_product_stock", {
    p_product_id: parsed.data.productId,
    p_delta: parsed.data.delta,
    p_reason: parsed.data.reason,
  })

  if (error) {
    return { error: error.message || "Error al ajustar el stock" }
  }

  revalidatePath("/dashboard/inventory")
  revalidatePath("/dashboard/pos")
  return { success: true, data }
}

export async function importProductsAction(businessId: string, rows: SpreadsheetProductRow[]) {
  if (!rows || rows.length === 0) {
    return { error: "No hay productos para importar" }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: "No autenticado" }
  }

  const { data, error } = await supabase.rpc("batch_import_products", {
    p_business_id: businessId,
    p_rows: rows as unknown as Json,
  })

  if (error) {
    return { error: error.message || "Error al importar productos" }
  }

  revalidatePath("/dashboard/inventory")
  revalidatePath("/dashboard/pos")
  return { success: true, data }
}
