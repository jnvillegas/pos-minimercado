"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import {
  openShiftSchema,
  closeShiftSchema,
  CloseShiftInput,
} from "@/lib/validations/cash-shift"

export async function openCashShiftAction(
  businessId: string,
  initialCash: number,
  registerName = "Caja Principal"
) {
  const parsed = openShiftSchema.safeParse({ initialCash, registerName })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Datos de apertura inválidos" }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: "No autenticado" }
  }

  let { data, error } = await supabase.rpc("open_cash_shift", {
    p_business_id: businessId,
    p_initial_cash: parsed.data.initialCash,
    p_register_name: parsed.data.registerName,
  })

  // Graceful fallback to legacy 2-param RPC if remote DB hasn't applied the multi-register migration yet
  const isMissingThreeParamRpc =
    error &&
    (error.code === "PGRST202" ||
      (error.message && error.message.toLowerCase().includes("schema cache")))

  if (isMissingThreeParamRpc) {
    const fallback = await supabase.rpc("open_cash_shift", {
      p_business_id: businessId,
      p_initial_cash: parsed.data.initialCash,
    })
    data = fallback.data
    error = fallback.error
  }

  if (error) {
    return { error: error.message || "Error al abrir la caja" }
  }

  revalidatePath("/dashboard/cash-register")
  revalidatePath("/dashboard/pos")
  revalidatePath("/dashboard")
  return { success: true, data }
}

export async function closeCashShiftAction(input: CloseShiftInput) {
  const parsed = closeShiftSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Datos de cierre inválidos" }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: "No autenticado" }
  }

  // Verify authorization before closing another user's shift
  const { data: targetShift } = await supabase
    .from("cash_shifts")
    .select("id, business_id, opened_by")
    .eq("id", parsed.data.shiftId)
    .maybeSingle()

  if (targetShift && targetShift.opened_by !== user.id) {
    const [{ data: membership }, { data: adminRecord }] = await Promise.all([
      supabase
        .from("business_members")
        .select("role")
        .eq("business_id", targetShift.business_id)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("platform_admins")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle(),
    ])

    const isPlatformAdmin = Boolean(adminRecord)
    const memberRole = membership?.role

    if (!isPlatformAdmin && memberRole === "cashier") {
      return { error: "Solo podés cerrar tu propia caja abierta." }
    }
  }

  const { data, error } = await supabase.rpc("close_cash_shift", {
    p_shift_id: parsed.data.shiftId,
    p_actual_cash: parsed.data.actualCash,
    p_notes: parsed.data.notes || null,
  })

  if (error) {
    return { error: error.message || "Error al cerrar la caja" }
  }

  revalidatePath("/dashboard/cash-register")
  revalidatePath("/dashboard/pos")
  revalidatePath("/dashboard")
  return { success: true, data }
}

export async function getActiveShiftMetricsAction(shiftId: string) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return { error: "No autenticado" }
  }

  const { data, error } = await supabase.rpc("get_active_shift_metrics", {
    p_shift_id: shiftId,
  })

  if (error) {
    return { error: error.message || "Error al obtener métricas del turno" }
  }

  return { success: true, data }
}
