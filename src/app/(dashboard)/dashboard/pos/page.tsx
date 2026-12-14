import React from "react"
import { connection } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getActiveBusinessContext } from "@/lib/auth/business-context"
import { PosTerminal, ProductItem, CategoryItem, CustomerPosItem } from "./pos-terminal"

export const instant = false

export default async function PosPage() {
  await connection()
  const { business, user } = await getActiveBusinessContext()

  const supabase = await createClient()

  // Fetch categories, active products, and active customers in parallel
  const [
    { data: rawCategories },
    rawProducts,
    rawCustomers,
  ] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name")
      .eq("business_id", business.id)
      .order("name", { ascending: true })
      .limit(500),
    (async (): Promise<Record<string, unknown>[] | null> => {
      const primaryRes = await supabase
        .from("products")
        .select("id, name, barcode, sale_price, cost_price, stock, category_id, sale_unit")
        .eq("business_id", business.id)
        .eq("is_active", true)
        .order("name", { ascending: true })
        .limit(1000)

      if (!primaryRes.error && primaryRes.data) {
        return primaryRes.data as unknown as Record<string, unknown>[]
      }

      // Fallback if sale_unit column is not yet migrated on remote DB
      const fallbackRes = await supabase
        .from("products")
        .select("id, name, barcode, sale_price, cost_price, stock, category_id")
        .eq("business_id", business.id)
        .eq("is_active", true)
        .order("name", { ascending: true })
        .limit(1000)
      return fallbackRes.data as unknown as Record<string, unknown>[] | null
    })(),
    (async () => {
      try {
        const { data } = await supabase
          .from("customers")
          .select("id, name, phone, dni_cuil, current_debt, credit_limit")
          .eq("business_id", business.id)
          .eq("is_active", true)
          .order("name", { ascending: true })
          .limit(500)
        return data
      } catch {
        return null
      }
    })(),
  ])

  const dbCustomers: CustomerPosItem[] = rawCustomers
    ? rawCustomers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone || "",
        dni_cuil: c.dni_cuil || "",
        current_debt: Number(c.current_debt || 0),
        credit_limit: Number(c.credit_limit || 0),
      }))
    : []

  // Fallback to user metadata
  const metaCustomers =
    (user?.user_metadata?.[`business_customers_${business.id}`] as Array<{
      id: string
      name: string
      phone?: string
      dni_cuil?: string
      current_debt?: number
      credit_limit?: number
      is_active?: boolean
    }>) || []

  const combinedMap = new Map<string, CustomerPosItem>()
  metaCustomers
    .filter((c) => c.is_active !== false)
    .forEach((c) => {
      combinedMap.set(c.id, {
        id: c.id,
        name: c.name,
        phone: c.phone || "",
        dni_cuil: c.dni_cuil || "",
        current_debt: Number(c.current_debt || 0),
        credit_limit: Number(c.credit_limit || 0),
      })
    })
  dbCustomers.forEach((c) => combinedMap.set(c.id, c))

  const customers: CustomerPosItem[] = Array.from(combinedMap.values()).sort((a, b) =>
    a.name.localeCompare(b.name, "es", { sensitivity: "base" })
  )

  const products: ProductItem[] = (rawProducts || []).map((p) => ({
    id: String(p.id),
    name: String(p.name),
    barcode: p.barcode ? String(p.barcode) : null,
    sale_price: Number(p.sale_price),
    cost_price: Number(p.cost_price),
    stock: Number(p.stock),
    category_id: p.category_id ? String(p.category_id) : null,
    sale_unit: p.sale_unit === "kg" ? "kg" : "unit",
  }))

  const categories: CategoryItem[] = (rawCategories || []).map((c) => ({
    id: c.id,
    name: c.name,
  }))

  return (
    <PosTerminal
      businessId={business.id}
      businessName={business.name}
      industry={business.industry}
      currency={business.currency || "ARS"}
      initialProducts={products}
      categories={categories}
      initialCustomers={customers}
    />
  )
}
