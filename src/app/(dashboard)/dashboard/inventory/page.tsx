import React from "react"
import { connection } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getActiveBusinessContext } from "@/lib/auth/business-context"
import {
  InventoryManager,
  ProductRecord,
  CategoryRecord,
  SupplierRecordOption,
} from "./inventory-manager"
import type { InventoryMovementRecord } from "./actions"

export const instant = false

export default async function InventoryPage() {
  await connection()
  const { business, role, isPlatformAdmin } = await getActiveBusinessContext()
  const canViewHistory =
    isPlatformAdmin || role === "owner" || role === "manager"

  const supabase = await createClient()

  // Fetch categories, active suppliers, active products, and (for authorized roles) stock audit history in parallel
  const [{ data: rawCategories }, rawSuppliers, rawProducts, movements] =
    await Promise.all([
      supabase
        .from("categories")
        .select("id, name")
        .eq("business_id", business.id)
        .order("name", { ascending: true })
        .limit(500),
      (async (): Promise<{ id: string; name: string }[] | null> => {
        try {
          const res = await supabase
            .from("suppliers")
            .select("id, name")
            .eq("business_id", business.id)
            .eq("is_active", true)
            .order("name", { ascending: true })
            .limit(500)
          return res.data
        } catch {
          return []
        }
      })(),
      (async (): Promise<Record<string, unknown>[] | null> => {
        const baseColumns =
          "id, name, barcode, category_id, cost_price, sale_price, stock, min_stock, image_url, is_active"
        let optionalColumns = [
          "supplier_id",
          "sale_unit",
          "wholesale_price",
          "wholesale_min_qty",
          "pack_label",
        ]
        const maxAttempts = optionalColumns.length + 1

        for (let attempt = 0; attempt < maxAttempts; attempt++) {
          const selectCols = [baseColumns, ...optionalColumns].join(", ")
          const res = await supabase
            .from("products")
            .select(selectCols)
            .eq("business_id", business.id)
            .eq("is_active", true)
            .order("name", { ascending: true })
            .limit(1000)

          if (!res.error && res.data) {
            return res.data as unknown as Record<string, unknown>[]
          }

          const errMsg = res.error?.message || ""
          const remaining = optionalColumns.filter((col) => !errMsg.includes(col))
          if (remaining.length === optionalColumns.length) {
            // Unrelated error or unrecognized column error: fall back to base columns once
            if (optionalColumns.length === 0) return null
            optionalColumns = []
          } else {
            optionalColumns = remaining
          }
        }

        return null
      })(),
      canViewHistory
        ? (async (): Promise<InventoryMovementRecord[]> => {
            try {
              const res = await supabase
                .from("inventory_movements")
                .select(
                  "id, product_id, product_name, user_id, actor_label, movement_type, quantity_delta, stock_before, stock_after, reason, created_at"
                )
                .eq("business_id", business.id)
                .order("created_at", { ascending: false })
                .limit(150)

              if (res.error || !res.data) return []

              return (res.data as Record<string, unknown>[]).map((m) => ({
                id: String(m.id),
                product_id: m.product_id ? String(m.product_id) : null,
                product_name: String(m.product_name || ""),
                user_id: String(m.user_id || ""),
                actor_label: String(m.actor_label || "Usuario"),
                movement_type: (
                  ["created", "edited", "adjustment", "deleted"].includes(
                    String(m.movement_type)
                  )
                    ? String(m.movement_type)
                    : "adjustment"
                ) as InventoryMovementRecord["movement_type"],
                quantity_delta: Number(m.quantity_delta || 0),
                stock_before: Number(m.stock_before || 0),
                stock_after: Number(m.stock_after || 0),
                reason: String(m.reason || ""),
                created_at: String(m.created_at || ""),
              }))
            } catch {
              return []
            }
          })()
        : Promise.resolve([] as InventoryMovementRecord[]),
    ])

  const products: ProductRecord[] = (rawProducts || []).map((p) => ({
    id: String(p.id),
    name: String(p.name),
    barcode: p.barcode ? String(p.barcode) : null,
    category_id: p.category_id ? String(p.category_id) : null,
    supplier_id: p.supplier_id ? String(p.supplier_id) : null,
    sale_unit: p.sale_unit === "kg" ? "kg" : "unit",
    cost_price: Number(p.cost_price),
    sale_price: Number(p.sale_price),
    wholesale_price: p.wholesale_price != null ? Number(p.wholesale_price) : null,
    wholesale_min_qty: p.wholesale_min_qty != null ? Number(p.wholesale_min_qty) : null,
    pack_label: p.pack_label ? String(p.pack_label) : null,
    stock: Number(p.stock),
    min_stock: Number(p.min_stock),
    image_url: p.image_url ? String(p.image_url) : null,
    is_active: Boolean(p.is_active),
  }))

  const categories: CategoryRecord[] = (rawCategories || []).map((c) => ({
    id: c.id,
    name: c.name,
  }))

  const suppliers: SupplierRecordOption[] = (rawSuppliers || []).map((s) => ({
    id: s.id,
    name: s.name,
  }))

  return (
    <div className="space-y-6">
      {/* Page Title & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-[#1F1F1F]">
            Inventario y Stock
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Control de productos, costos, precios de venta, margen comercial, proveedores y alertas de stock
          </p>
        </div>
      </div>

      <InventoryManager
        initialProducts={products}
        initialCategories={categories}
        initialSuppliers={suppliers}
        initialMovements={movements}
        canViewHistory={canViewHistory}
        businessId={business.id}
        currency={business.currency || "ARS"}
        industry={business.industry}
      />
    </div>
  )
}
