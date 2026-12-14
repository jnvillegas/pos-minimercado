import React from "react"
import { connection } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { getActiveBusinessContext } from "@/lib/auth/business-context"
import {
  CashRegisterView,
  OpenShiftEntry,
  ShiftMetrics,
  ShiftRecord,
} from "./cash-register-view"

export const instant = false

type RawShiftRow = {
  id: string
  business_id: string
  opened_by: string
  closed_by: string | null
  opened_at: string
  closed_at: string | null
  initial_cash: number | string
  expected_cash: number | string | null
  actual_cash: number | string | null
  difference: number | string | null
  notes: string | null
  status: string
  created_at: string
  register_name?: string | null
}

function mapShiftRow(row: RawShiftRow): ShiftRecord {
  return {
    id: row.id,
    business_id: row.business_id,
    opened_by: row.opened_by,
    closed_by: row.closed_by,
    opened_at: row.opened_at,
    closed_at: row.closed_at,
    initial_cash: Number(row.initial_cash),
    expected_cash: row.expected_cash !== null ? Number(row.expected_cash) : null,
    actual_cash: row.actual_cash !== null ? Number(row.actual_cash) : null,
    difference: row.difference !== null ? Number(row.difference) : null,
    notes: row.notes,
    status: row.status as "open" | "closed",
    created_at: row.created_at,
    register_name:
      typeof row.register_name === "string" && row.register_name.trim().length > 0
        ? row.register_name.trim()
        : "Caja Principal",
  }
}

export default async function CashRegisterPage() {
  await connection()
  const { user, business, role } = await getActiveBusinessContext()

  const supabase = await createClient()

  const legacyShiftColumns =
    "id, business_id, opened_by, closed_by, opened_at, closed_at, initial_cash, expected_cash, actual_cash, difference, notes, status, created_at"
  const shiftColumnsWithRegister = `${legacyShiftColumns}, register_name`

  // 1. Fetch all open shifts and closed shift history in parallel (with fallback if register_name is not yet migrated)
  const [openRes, historyRes] = await Promise.all([
    supabase
      .from("cash_shifts")
      .select(shiftColumnsWithRegister)
      .eq("business_id", business.id)
      .eq("status", "open")
      .order("opened_at", { ascending: true })
      .limit(20),
    supabase
      .from("cash_shifts")
      .select(shiftColumnsWithRegister)
      .eq("business_id", business.id)
      .eq("status", "closed")
      .order("created_at", { ascending: false })
      .limit(30),
  ])

  let rawOpenShifts: RawShiftRow[] = (openRes.data as RawShiftRow[] | null) || []
  let rawHistory: RawShiftRow[] = (historyRes.data as RawShiftRow[] | null) || []

  if (openRes.error || historyRes.error) {
    const [fallbackOpen, fallbackHistory] = await Promise.all([
      openRes.error
        ? supabase
            .from("cash_shifts")
            .select(legacyShiftColumns)
            .eq("business_id", business.id)
            .eq("status", "open")
            .order("opened_at", { ascending: true })
            .limit(20)
        : Promise.resolve({ data: rawOpenShifts }),
      historyRes.error
        ? supabase
            .from("cash_shifts")
            .select(legacyShiftColumns)
            .eq("business_id", business.id)
            .eq("status", "closed")
            .order("created_at", { ascending: false })
            .limit(30)
        : Promise.resolve({ data: rawHistory }),
    ])

    rawOpenShifts = (fallbackOpen.data as RawShiftRow[] | null) || []
    rawHistory = (fallbackHistory.data as RawShiftRow[] | null) || []
  }

  const isCashier = role === "cashier"

  const mappedOpenShifts: ShiftRecord[] = rawOpenShifts.map(mapShiftRow)
  const inUseRegisterNames: string[] = mappedOpenShifts.map((s) => s.register_name)
  const visibleOpenShifts: ShiftRecord[] = isCashier
    ? mappedOpenShifts.filter((s) => s.opened_by === user.id)
    : mappedOpenShifts

  const historyShifts: ShiftRecord[] = rawHistory.map((row) => {
    const mapped = mapShiftRow(row)
    return isCashier
      ? { ...mapped, expected_cash: null, difference: null }
      : mapped
  })

  // 2. Fetch live metrics only for visible open shifts in parallel
  const metricsResults = await Promise.all(
    visibleOpenShifts.map(async (shift): Promise<ShiftMetrics | null> => {
      const { data: metricsData } = await supabase.rpc("get_active_shift_metrics", {
        p_shift_id: shift.id,
      })

      if (!metricsData) return null
      const m = metricsData as Record<string, unknown>
      return {
        shift_id: String(m.shift_id),
        status: String(m.status),
        initial_cash: Number(m.initial_cash || 0),
        opened_at: String(m.opened_at),
        cash_sales: Number(m.cash_sales || 0),
        digital_sales: Number(m.digital_sales || 0),
        total_sales: Number(m.total_sales || 0),
        sales_count: Number(m.sales_count || 0),
        expected_cash: Number(m.expected_cash || 0),
      }
    })
  )

  // 3. Optionally resolve operator display names from user_profiles (resilient if table/policy unavailable)
  const operatorNamesMap = new Map<string, string>()
  const uniqueOpenerIds = Array.from(
    new Set(visibleOpenShifts.map((s) => s.opened_by).filter(Boolean))
  )

  if (uniqueOpenerIds.length > 0) {
    try {
      const { data: profiles } = await supabase
        .from("user_profiles")
        .select("id, full_name")
        .in("id", uniqueOpenerIds)

      if (profiles) {
        for (const p of profiles as { id: string; full_name: string | null }[]) {
          if (p.full_name && p.full_name.trim().length > 0) {
            operatorNamesMap.set(p.id, p.full_name.trim())
          }
        }
      }
    } catch {
      // Ignore profile lookup errors and use safe display fallbacks
    }
  }

  const openShifts: OpenShiftEntry[] = visibleOpenShifts.map((shift, idx) => {
    const profileName = operatorNamesMap.get(shift.opened_by)
    const fallbackName = shift.opened_by === user.id ? "Vos" : "Cajero"
    return {
      shift,
      metrics: metricsResults[idx] ?? null,
      operatorName: profileName || fallbackName,
    }
  })

  return (
    <div className="space-y-6">
      {/* Title */}
      <div>
        <h1 className="text-2xl font-black tracking-tight text-[#1F1F1F]">
          Caja y Control de Turnos
        </h1>
        <p className="text-xs text-neutral-500 mt-0.5">
          Apertura de turno, múltiples cajas en simultáneo, arqueo ciego y auditoría de efectivo
        </p>
      </div>

      <CashRegisterView
        currentUserId={user.id}
        openShifts={openShifts}
        inUseRegisterNames={inUseRegisterNames}
        historyShifts={historyShifts}
        businessId={business.id}
        currency={business.currency || "ARS"}
        userEmail={user.email || ""}
        userRole={role}
      />
    </div>
  )
}
