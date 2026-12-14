import React from "react"
import { connection } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getActiveBusinessContext } from "@/lib/auth/business-context"
import {
  MovementsManager,
  UnifiedActivityItem,
} from "./movements-manager"

export const instant = false

export default async function MovementsPage() {
  await connection()
  const { user, business } = await getActiveBusinessContext()

  const supabase = await createClient()

  // Fetch active open shift (preferring current user's open shift), POS sales with line items, and manual cash movements in parallel
  const [
    { data: userOpenShift },
    { data: anyOpenShift },
    { data: rawSales, error: salesError },
    { data: rawMovements, error: movementsError },
  ] = await Promise.all([
    supabase
      .from("cash_shifts")
      .select("id")
      .eq("business_id", business.id)
      .eq("opened_by", user.id)
      .eq("status", "open")
      .limit(1)
      .maybeSingle(),
    supabase
      .from("cash_shifts")
      .select("id")
      .eq("business_id", business.id)
      .eq("status", "open")
      .limit(1)
      .maybeSingle(),
    supabase
      .from("sales")
      .select(`
        id,
        total_amount,
        payment_method,
        discount_amount,
        created_at,
        shift_id,
        sale_items (
          product_name,
          quantity,
          unit_price,
          subtotal
        )
      `)
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("cash_movements")
      .select(
        "id, type, category, concept, amount, payment_method, created_at, notes, shift_id"
      )
      .eq("business_id", business.id)
      .order("created_at", { ascending: false })
      .limit(100),
  ])

  const openShift = userOpenShift ?? anyOpenShift

  if (salesError) {
    console.error("Error fetching sales for movements:", salesError)
  }

  if (movementsError) {
    console.error("Error fetching movements for movements page:", movementsError)
  }

  // Build unified items
  const saleItems: UnifiedActivityItem[] = (rawSales || []).map((s) => ({
    id: s.id,
    source: "sale",
    type: "income",
    category: "Venta POS",
    concept: `Venta #${s.id.substring(0, 8)}`,
    amount: Number(s.total_amount),
    payment_method: s.payment_method,
    created_at: s.created_at,
    shift_id: s.shift_id,
    items: (s.sale_items || []).map(
      (item: {
        product_name: string
        quantity: number | string
        unit_price: number | string
        subtotal: number | string
      }) => ({
        product_name: item.product_name,
        quantity: Number(item.quantity),
        unit_price: Number(item.unit_price),
        total_price: Number(item.subtotal),
      })
    ),
  }))

  const movementItems: UnifiedActivityItem[] = (rawMovements || []).map((m) => ({
    id: m.id,
    source: "movement",
    type: m.type as "income" | "expense",
    category: m.category,
    concept: m.concept,
    amount: Number(m.amount),
    payment_method: m.payment_method,
    created_at: m.created_at,
    notes: m.notes,
    shift_id: m.shift_id,
  }))

  // Merge and sort descending
  const unifiedItems = [...saleItems, ...movementItems].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  )

  return (
    <MovementsManager
      initialItems={unifiedItems}
      businessId={business.id}
      currency={business.currency || "ARS"}
      isCashShiftOpen={Boolean(openShift)}
    />
  )
}
