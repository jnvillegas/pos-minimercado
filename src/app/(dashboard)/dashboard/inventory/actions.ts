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
import {
  barcodesMatch,
  normalizeBarcodeForStorage,
  normalizeBarcodeKey,
  normalizeProductNameForDisplay,
  normalizeProductNameKey,
} from "@/lib/utils/product-normalization"

const OPTIONAL_PRODUCT_COLUMNS = [
  "supplier_id",
  "sale_unit",
  "wholesale_price",
  "wholesale_min_qty",
  "pack_label",
] as const

export interface InventoryMovementRecord {
  id: string
  product_id: string | null
  product_name: string
  user_id: string
  actor_label: string
  movement_type: "created" | "edited" | "adjustment" | "deleted"
  quantity_delta: number
  stock_before: number
  stock_after: number
  reason: string
  created_at: string
}

interface InventoryMovementInsert {
  business_id: string
  product_id: string | null
  product_name: string
  user_id: string
  actor_label: string
  movement_type: "created" | "edited" | "adjustment" | "deleted"
  quantity_delta: number
  stock_before: number
  stock_after: number
  reason: string
}

function resolveActorLabel(user: {
  email?: string | null
  user_metadata?: Record<string, unknown> | null
}): string {
  const fullName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : ""
  return fullName || user.email || "Usuario"
}

async function logInventoryMovement(
  supabase: Awaited<ReturnType<typeof createClient>>,
  entry: InventoryMovementInsert
) {
  try {
    const { error } = await supabase.from("inventory_movements").insert(entry)
    if (error) {
      // Ignore errors (e.g. table not yet migrated) so inventory actions remain non-blocking
      return
    }
  } catch {
    // Non-blocking audit log
  }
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

  const targetNameKey = normalizeProductNameKey(name)
  const targetBarcodeKey = barcode ? normalizeBarcodeKey(barcode) : ""
  const excluded = new Set(excludeProductIds)

  for (const existing of activeProducts) {
    if (excluded.has(existing.id)) continue

    if (
      targetBarcodeKey &&
      barcode &&
      existing.barcode &&
      barcodesMatch(existing.barcode, barcode)
    ) {
      return `Ya existe un producto activo con ese código de barras ("${existing.name}").`
    }

    if (targetNameKey && normalizeProductNameKey(existing.name) === targetNameKey) {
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

  const normalizedName = normalizeProductNameForDisplay(parsed.data.name)
  const barcode = normalizeBarcodeForStorage(parsed.data.barcode)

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
    wholesale_price: parsed.data.wholesale_price ?? null,
    wholesale_min_qty: parsed.data.wholesale_min_qty ?? null,
    pack_label: parsed.data.pack_label ? parsed.data.pack_label.trim() : null,
    stock: parsed.data.stock,
    min_stock: parsed.data.min_stock,
    image_url: parsed.data.image_url || null,
    is_active: parsed.data.is_active,
  }

  // If barcode provided, check if a soft-deleted product exists with this barcode
  let saved: Record<string, unknown> | null = null
  let reactivated = false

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

      saved = data as Record<string, unknown>
      reactivated = true
    }
  }

  if (!saved) {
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

    saved = data as Record<string, unknown>
  }

  const savedStock = Number(saved?.stock || 0)
  await logInventoryMovement(supabase, {
    business_id: businessId,
    product_id: saved?.id ? String(saved.id) : null,
    product_name: String(saved?.name || normalizedName),
    user_id: user.id,
    actor_label: resolveActorLabel(user),
    movement_type: "created",
    quantity_delta: savedStock,
    stock_before: 0,
    stock_after: savedStock,
    reason: reactivated ? "Producto reactivado" : "Alta de producto",
  })

  revalidatePath("/dashboard/inventory")
  revalidatePath("/dashboard/pos")
  return { success: true, data: saved }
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

  const normalizedName = normalizeProductNameForDisplay(parsed.data.name)
  const barcode = normalizeBarcodeForStorage(parsed.data.barcode)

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

  // Capture current product state before updating for audit comparison
  type ProductAuditSnapshot = {
    name?: string | null
    stock?: number | null
    cost_price?: number | null
    sale_price?: number | null
    sale_unit?: string | null
    wholesale_price?: number | null
    wholesale_min_qty?: number | null
    pack_label?: string | null
  }
  let prevSnapshot: ProductAuditSnapshot | null = null

  const snapshotBaseCols = "name, stock, cost_price, sale_price"
  let snapshotOptionalCols = [
    "sale_unit",
    "wholesale_price",
    "wholesale_min_qty",
    "pack_label",
  ]
  const maxSnapshotAttempts = snapshotOptionalCols.length + 1
  for (let attempt = 0; attempt < maxSnapshotAttempts; attempt++) {
    const selectCols = [snapshotBaseCols, ...snapshotOptionalCols].join(", ")
    const prevRes = await supabase
      .from("products")
      .select(selectCols)
      .eq("id", productId)
      .eq("business_id", businessId)
      .maybeSingle()

    if (!prevRes.error && prevRes.data) {
      prevSnapshot = prevRes.data as unknown as ProductAuditSnapshot
      break
    }

    const errMsg = prevRes.error?.message || ""
    const remaining = snapshotOptionalCols.filter((col) => !errMsg.includes(col))
    if (remaining.length === snapshotOptionalCols.length) {
      if (snapshotOptionalCols.length === 0) break
      snapshotOptionalCols = []
    } else {
      snapshotOptionalCols = remaining
    }
  }

  const updateData: Record<string, unknown> = {
    name: normalizedName,
    barcode,
    category_id: parsed.data.category_id || null,
    supplier_id: parsed.data.supplier_id || null,
    sale_unit: parsed.data.sale_unit || "unit",
    cost_price: parsed.data.cost_price,
    sale_price: parsed.data.sale_price,
    wholesale_price: parsed.data.wholesale_price ?? null,
    wholesale_min_qty: parsed.data.wholesale_min_qty ?? null,
    pack_label: parsed.data.pack_label ? parsed.data.pack_label.trim() : null,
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

  if (prevSnapshot) {
    const savedRow = data as Record<string, unknown>
    const stockBefore = Number(prevSnapshot.stock || 0)
    const stockAfter = Number(savedRow?.stock ?? parsed.data.stock ?? 0)
    const stockChanged = stockBefore !== stockAfter
    const prevWholesalePrice =
      prevSnapshot.wholesale_price != null ? Number(prevSnapshot.wholesale_price) : null
    const nextWholesalePrice =
      savedRow?.wholesale_price != null ? Number(savedRow.wholesale_price) : null
    const prevWholesaleMinQty =
      prevSnapshot.wholesale_min_qty != null ? Number(prevSnapshot.wholesale_min_qty) : null
    const nextWholesaleMinQty =
      savedRow?.wholesale_min_qty != null ? Number(savedRow.wholesale_min_qty) : null
    const prevPackLabel = prevSnapshot.pack_label ? String(prevSnapshot.pack_label).trim() : null
    const nextPackLabel = savedRow?.pack_label ? String(savedRow.pack_label).trim() : null

    const priceChanged =
      Number(prevSnapshot.sale_price || 0) !== Number(savedRow?.sale_price ?? parsed.data.sale_price) ||
      Number(prevSnapshot.cost_price || 0) !== Number(savedRow?.cost_price ?? parsed.data.cost_price) ||
      prevWholesalePrice !== nextWholesalePrice
    const wholesaleConfigChanged =
      prevWholesaleMinQty !== nextWholesaleMinQty || prevPackLabel !== nextPackLabel
    const nameChanged = (prevSnapshot.name || "") !== String(savedRow?.name || normalizedName)
    const unitChanged =
      (prevSnapshot.sale_unit || "unit") !==
      String(savedRow?.sale_unit || parsed.data.sale_unit || "unit")

    if (stockChanged || priceChanged || nameChanged || unitChanged || wholesaleConfigChanged) {
      let reason = "Datos del producto modificados"
      if (stockChanged && priceChanged) {
        reason = "Stock y precios modificados"
      } else if (stockChanged) {
        reason = "Stock modificado en edición"
      } else if (priceChanged) {
        reason = "Precio actualizado"
      }

      await logInventoryMovement(supabase, {
        business_id: businessId,
        product_id: productId,
        product_name: String(savedRow?.name || normalizedName),
        user_id: user.id,
        actor_label: resolveActorLabel(user),
        movement_type: "edited",
        quantity_delta: stockAfter - stockBefore,
        stock_before: stockBefore,
        stock_after: stockAfter,
        reason,
      })
    }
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

  // Fetch snapshot before deleting/archiving
  const { data: prev } = await supabase
    .from("products")
    .select("name, stock")
    .eq("id", productId)
    .eq("business_id", businessId)
    .maybeSingle()

  // Check if product has any sales history
  const { count } = await supabase
    .from("sale_items")
    .select("id", { count: "exact", head: true })
    .eq("product_id", productId)

  const hasSalesHistory = Boolean(count && count > 0)

  if (!hasSalesHistory) {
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

  if (prev) {
    const stockBefore = Number(prev.stock || 0)
    await logInventoryMovement(supabase, {
      business_id: businessId,
      product_id: hasSalesHistory ? productId : null,
      product_name: String(prev.name || "Producto"),
      user_id: user.id,
      actor_label: resolveActorLabel(user),
      movement_type: "deleted",
      quantity_delta: hasSalesHistory ? 0 : -stockBefore,
      stock_before: stockBefore,
      stock_after: hasSalesHistory ? stockBefore : 0,
      reason: hasSalesHistory
        ? "Producto archivado (con historial de ventas)"
        : "Producto eliminado",
    })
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

  const normalizedRows: SpreadsheetProductRow[] = []
  const seenNamesInBatch = new Map<string, string>()
  const seenBarcodesInBatch = new Map<string, string>()

  for (const row of rows) {
    const displayName = normalizeProductNameForDisplay(row.name || "")
    const nameKey = normalizeProductNameKey(displayName)
    if (!displayName || !nameKey) {
      continue
    }

    const barcode = normalizeBarcodeForStorage(row.barcode)
    const barcodeKey = barcode ? normalizeBarcodeKey(barcode) : ""

    const existingBatchName = seenNamesInBatch.get(nameKey)
    if (existingBatchName) {
      return {
        error: `El archivo contiene productos duplicados por nombre ("${displayName}" y "${existingBatchName}"). Corregilo antes de importar.`,
      }
    }

    if (barcodeKey) {
      const existingBatchBarcodeOwner = seenBarcodesInBatch.get(barcodeKey)
      if (existingBatchBarcodeOwner) {
        return {
          error: `El archivo contiene códigos de barras duplicados ("${barcode}" en "${displayName}" y "${existingBatchBarcodeOwner}"). Corregilo antes de importar.`,
        }
      }
      seenBarcodesInBatch.set(barcodeKey, displayName)
    }

    const parseOptionalNumber = (val: unknown): number | null => {
      if (val === undefined || val === null) return null
      if (typeof val === "string" && val.trim() === "") return null
      const num = typeof val === "number" ? val : Number(val)
      return Number.isFinite(num) ? num : NaN
    }

    const wholesalePrice = parseOptionalNumber(row.wholesale_price)
    const wholesaleMinQty = parseOptionalNumber(row.wholesale_min_qty)
    const packLabel =
      typeof row.pack_label === "string" && row.pack_label.trim() !== ""
        ? row.pack_label.trim()
        : null

    if (wholesalePrice !== null && (Number.isNaN(wholesalePrice) || wholesalePrice < 0)) {
      return {
        error: `El producto "${displayName}" tiene un precio mayorista inválido (debe ser un número mayor o igual a 0).`,
      }
    }

    if (wholesaleMinQty !== null && (Number.isNaN(wholesaleMinQty) || wholesaleMinQty <= 0)) {
      return {
        error: `El producto "${displayName}" tiene un mínimo mayorista inválido (debe ser mayor a 0).`,
      }
    }

    if (wholesaleMinQty !== null && wholesalePrice === null) {
      return {
        error: `El producto "${displayName}" define mínimo mayorista sin precio mayorista. Completá ambos o dejá el mínimo vacío.`,
      }
    }

    if (packLabel && packLabel.length > 32) {
      return {
        error: `El producto "${displayName}" tiene una presentación de más de 32 caracteres ("${packLabel}").`,
      }
    }

    seenNamesInBatch.set(nameKey, displayName)
    normalizedRows.push({
      ...row,
      name: displayName,
      barcode,
      wholesale_price: wholesalePrice,
      wholesale_min_qty: wholesaleMinQty,
      pack_label: packLabel,
    })
  }

  if (normalizedRows.length === 0) {
    return { error: "No hay productos válidos para importar" }
  }

  // Validate against existing active products to prevent cross-product collisions
  const { data: activeProducts } = await supabase
    .from("products")
    .select("id, name, barcode")
    .eq("business_id", businessId)
    .eq("is_active", true)
    .limit(5000)

  if (activeProducts && activeProducts.length > 0) {
    const existingByNameKey = new Map<string, { id: string; name: string; barcode: string | null }>()
    const existingByBarcodeKey = new Map<string, { id: string; name: string; barcode: string | null }>()

    for (const prod of activeProducts) {
      const nameKey = normalizeProductNameKey(prod.name)
      if (nameKey && !existingByNameKey.has(nameKey)) {
        existingByNameKey.set(nameKey, prod)
      }
      if (prod.barcode) {
        const barcodeKey = normalizeBarcodeKey(prod.barcode)
        if (barcodeKey && !existingByBarcodeKey.has(barcodeKey)) {
          existingByBarcodeKey.set(barcodeKey, prod)
        }
      }
    }

    const matchedExistingTargets = new Map<string, string>()

    for (const row of normalizedRows) {
      const nameKey = normalizeProductNameKey(row.name)
      const barcodeKey = row.barcode ? normalizeBarcodeKey(row.barcode) : ""
      const matchByBarcode = barcodeKey ? existingByBarcodeKey.get(barcodeKey) : undefined
      const matchByName = nameKey ? existingByNameKey.get(nameKey) : undefined

      if (matchByBarcode && matchByName && matchByBarcode.id !== matchByName.id) {
        return {
          error: `Conflicto al importar "${row.name}": el código de barras ya pertenece a "${matchByBarcode.name}" y el nombre coincide con "${matchByName.name}".`,
        }
      }

      const target = matchByBarcode ?? matchByName
      if (target) {
        const previousRowName = matchedExistingTargets.get(target.id)
        if (previousRowName) {
          return {
            error: `Dos filas del archivo ("${previousRowName}" y "${row.name}") coinciden con el mismo producto existente ("${target.name}").`,
          }
        }
        matchedExistingTargets.set(target.id, row.name)
      }
    }
  }

  const { data, error } = await supabase.rpc("batch_import_products", {
    p_business_id: businessId,
    p_rows: normalizedRows as unknown as Json,
  })

  if (error) {
    if (error.code === "23505") {
      return {
        error: "La importación contiene un nombre o código de barras que ya existe en otro producto activo.",
      }
    }
    return { error: error.message || "Error al importar productos" }
  }

  revalidatePath("/dashboard/inventory")
  revalidatePath("/dashboard/pos")
  return { success: true, data }
}
