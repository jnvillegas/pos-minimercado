"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { isUserPlatformAdmin } from "@/lib/auth/platform-admin"
import { inviteSchema } from "@/lib/validations/team"

async function getTeamActorPermissions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  user: { id: string; email?: string | null },
  businessId: string
) {
  const [isPlatformAdmin, memberRes] = await Promise.all([
    isUserPlatformAdmin(supabase, user),
    supabase
      .from("business_members")
      .select("role")
      .eq("business_id", businessId)
      .eq("user_id", user.id)
      .maybeSingle(),
  ])

  return {
    isPlatformAdmin,
    memberRole: memberRes.data?.role ?? null,
  }
}

export async function createInvitationAction(
  businessId: string,
  email: string,
  role: "manager" | "cashier"
) {
  const parsed = inviteSchema.safeParse({ email, role })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Datos de invitación inválidos" }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: "No autenticado" }
  }

  const { isPlatformAdmin, memberRole } = await getTeamActorPermissions(
    supabase,
    user,
    businessId
  )

  if (!isPlatformAdmin && memberRole !== "owner") {
    if (memberRole === "manager") {
      if (parsed.data.role !== "cashier") {
        return {
          error: "Como encargado solo podés invitar usuarios con rol de Cajero.",
        }
      }
    } else {
      return { error: "No tenés permisos para invitar miembros al equipo" }
    }
  }

  const { data, error } = await supabase
    .from("business_invitations")
    .insert({
      business_id: businessId,
      email: parsed.data.email,
      role: parsed.data.role,
      invited_by: user.id,
    })
    .select()
    .single()

  if (error) {
    if (error.code === "23505") {
      return { error: "Ya existe una invitación pendiente para ese correo" }
    }
    return { error: error.message || "Error al generar invitación" }
  }

  revalidatePath("/dashboard/settings/team")
  return { success: true, data }
}

export async function revokeInvitationAction(inviteId: string, businessId: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: "No autenticado" }
  }

  const { isPlatformAdmin, memberRole } = await getTeamActorPermissions(
    supabase,
    user,
    businessId
  )

  if (!isPlatformAdmin && memberRole !== "owner" && memberRole !== "manager") {
    return { error: "No tenés permisos para revocar invitaciones" }
  }

  const { data: targetInvite } = await supabase
    .from("business_invitations")
    .select("id, role")
    .eq("id", inviteId)
    .eq("business_id", businessId)
    .maybeSingle()

  if (!targetInvite) {
    return { error: "Invitación no encontrada" }
  }

  if (!isPlatformAdmin && memberRole === "manager" && targetInvite.role !== "cashier") {
    return {
      error: "Como encargado solo podés revocar invitaciones de Cajero.",
    }
  }

  const { error } = await supabase
    .from("business_invitations")
    .update({ status: "revoked" })
    .eq("id", inviteId)
    .eq("business_id", businessId)

  if (error) {
    return { error: error.message || "Error al revocar la invitación" }
  }

  revalidatePath("/dashboard/settings/team")
  return { success: true }
}

export async function updateTeamMemberRoleAction(
  memberId: string,
  businessId: string,
  newRole: "manager" | "cashier"
) {
  if (newRole !== "manager" && newRole !== "cashier") {
    return { error: "El rol debe ser Encargado o Cajero" }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: "No autenticado" }
  }

  const { isPlatformAdmin, memberRole } = await getTeamActorPermissions(
    supabase,
    user,
    businessId
  )

  if (!isPlatformAdmin && memberRole !== "owner") {
    return { error: "Solo el dueño o soporte puede cambiar roles del equipo" }
  }

  const { data: target } = await supabase
    .from("business_members")
    .select("role, user_id")
    .eq("id", memberId)
    .eq("business_id", businessId)
    .maybeSingle()

  if (!target) {
    return { error: "Miembro no encontrado" }
  }

  if (target.role === "owner") {
    return { error: "No podés modificar el rol del dueño del negocio" }
  }

  if (target.user_id === user.id) {
    return { error: "No podés modificar tu propio rol" }
  }

  const { error: rpcError } = await supabase.rpc("update_business_member_role", {
    p_business_id: businessId,
    p_member_id: memberId,
    p_new_role: newRole,
  })

  if (rpcError) {
    const isMissingRpc =
      rpcError.code === "PGRST202" || rpcError.code === "42883"

    if (isMissingRpc) {
      const { error: updateError } = await supabase
        .from("business_members")
        .update({ role: newRole })
        .eq("id", memberId)
        .eq("business_id", businessId)

      if (updateError) {
        return { error: updateError.message || "Error al actualizar el rol" }
      }
    } else {
      return { error: rpcError.message || "Error al actualizar el rol" }
    }
  }

  revalidatePath("/dashboard/settings/team")
  return { success: true, role: newRole }
}

export async function removeTeamMemberAction(memberId: string, businessId: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: "No autenticado" }
  }

  const { isPlatformAdmin, memberRole } = await getTeamActorPermissions(
    supabase,
    user,
    businessId
  )

  if (!isPlatformAdmin && memberRole !== "owner") {
    return { error: "Solo el dueño o soporte puede desvincular miembros del equipo" }
  }

  // Check if target is not the owner
  const { data: target } = await supabase
    .from("business_members")
    .select("role, user_id")
    .eq("id", memberId)
    .eq("business_id", businessId)
    .maybeSingle()

  if (!target) {
    return { error: "Miembro no encontrado" }
  }

  if (target.role === "owner" || target.user_id === user.id) {
    return { error: "No podés eliminar al dueño del negocio" }
  }

  const { error } = await supabase
    .from("business_members")
    .delete()
    .eq("id", memberId)
    .eq("business_id", businessId)

  if (error) {
    return { error: error.message || "Error al desvincular al miembro" }
  }

  revalidatePath("/dashboard/settings/team")
  return { success: true }
}
