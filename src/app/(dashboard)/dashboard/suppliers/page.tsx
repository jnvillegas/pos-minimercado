import React from "react"
import { connection } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getActiveBusinessContext } from "@/lib/auth/business-context"
import { SuppliersView } from "./suppliers-view"
import { SupplierRecord } from "./actions"

export const instant = false

export default async function SuppliersPage() {
  await connection()
  const { business, user } = await getActiveBusinessContext()

  const supabase = await createClient()

  // 1. Fetch suppliers and product supplier_id counts in parallel (with error resilience)
  const [dbSuppliers, prodData] = await Promise.all([
    (async (): Promise<SupplierRecord[]> => {
      try {
        const { data } = await supabase
          .from("suppliers")
          .select(
            "id, business_id, name, contact_name, phone, email, cuit, delivery_days, payment_info, notes, is_active, created_at"
          )
          .eq("business_id", business.id)
          .order("name", { ascending: true })
          .limit(300)

        return data ? (data as SupplierRecord[]) : []
      } catch {
        return []
      }
    })(),
    (async (): Promise<{ supplier_id: string | null }[] | null> => {
      try {
        const { data } = await supabase
          .from("products")
          .select("supplier_id")
          .eq("business_id", business.id)
          .eq("is_active", true)
          .limit(1000)
        return data
      } catch {
        // If supplier_id column is not yet present on remote DB
        return null
      }
    })(),
  ])

  // 2. Fetch metadata fallback (in case remote migrations are not yet applied)
  const metaSuppliers =
    (user.user_metadata?.[`business_suppliers_${business.id}`] as SupplierRecord[]) || []

  // Combine DB & Metadata suppliers (avoiding duplicate IDs)
  const combinedMap = new Map<string, SupplierRecord>()
  metaSuppliers.forEach((s) => combinedMap.set(s.id, s))
  dbSuppliers.forEach((s) => combinedMap.set(s.id, s))

  let suppliersList = Array.from(combinedMap.values())

  // Default seed if totally empty so user sees examples
  if (suppliersList.length === 0) {
    suppliersList = []
  }

  // 3. Count products linked per supplier
  if (prodData) {
    const counts: Record<string, number> = {}
    prodData.forEach((p) => {
      if (p.supplier_id) {
        counts[p.supplier_id] = (counts[p.supplier_id] || 0) + 1
      }
    })

    suppliersList = suppliersList.map((s) => ({
      ...s,
      products_count: counts[s.id] || 0,
    }))
  }

  return (
    <SuppliersView
      initialSuppliers={suppliersList}
      businessName={business.name}
      businessId={business.id}
      industry={business.industry}
    />
  )
}
