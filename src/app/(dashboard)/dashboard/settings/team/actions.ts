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

async function revokeOrDeleteInvitation(
  supabase: Awaited<ReturnType<typeof createClient>>,
  inviteId: string,
  businessId: string
): Promise<string | null> {
  const { error: revokeError } = await supabase
    .from("business_invitations")
    .update({ status: "revoked" })
    .eq("id", inviteId)
    .eq("business_id", businessId)

  if (!revokeError) {
    return null
  }

  if (revokeError.code === "23505") {
    const { error: deleteError } = await supabase
      .from("business_invitations")
      .delete()
      .eq("id", inviteId)
      .eq("business_id", businessId)

    return deleteError ? deleteError.message : null
  }

  return revokeError.message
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

  const normalizedEmail = parsed.data.email.trim().toLowerCase()

  const { data: pendingInvites } = await supabase
    .from("business_invitations")
    .select("id, email, expires_at")
    .eq("business_id", businessId)
    .eq("status", "pending")

  const existingPending = (pendingInvites || []).find(
    (inv) => inv.email.trim().toLowerCase() === normalizedEmail
  )

  let replacedInviteId: string | undefined

  if (existingPending) {
    const isExpired = new Date(existingPending.expires_at) <= new Date()
    if (!isExpired) {
      return {
        error:
          "Ya existe una invitación vigente para ese correo. Copiá su enlace desde 'Invitaciones Pendientes' abajo o revocala primero.",
      }
    }

    const cleanupError = await revokeOrDeleteInvitation(
      supabase,
      existingPending.id,
      businessId
    )

    if (cleanupError) {
      return {
        error: cleanupError || "No se pudo reemplazar la invitación expirada",
      }
    }

    replacedInviteId = existingPending.id
  }

  const { data, error } = await supabase
    .from("business_invitations")
    .insert({
      business_id: businessId,
      email: normalizedEmail,
      role: parsed.data.role,
      invited_by: user.id,
    })
    .select()
    .single()

  if (error) {
    if (error.code === "23505") {
      return {
        error:
          "Ya existe una invitación vigente para ese correo. Copiá su enlace desde 'Invitaciones Pendientes' abajo o revocala primero.",
      }
    }
    return { error: error.message || "Error al generar invitación" }
  }

  revalidatePath("/dashboard/settings/team")
  return { success: true, data, replacedInviteId }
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

  const revokeError = await revokeOrDeleteInvitation(supabase, inviteId, businessId)

  if (revokeError) {
    return { error: revokeError || "Error al revocar la invitación" }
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

function normalizeOptionalField(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

export async function updateTeamMemberDetailsAction(
  businessId: string,
  memberId: string,
  details: {
    display_name?: string | null
    phone?: string | null
    notes?: string | null
  }
) {
  const displayName = normalizeOptionalField(details.display_name)
  const phone = normalizeOptionalField(details.phone)
  const notes = normalizeOptionalField(details.notes)

  if (displayName && displayName.length > 80) {
    return { error: "El nombre o alias no puede superar los 80 caracteres" }
  }
  if (phone && phone.length > 32) {
    return { error: "El teléfono no puede superar los 32 caracteres" }
  }
  if (notes && notes.length > 200) {
    return { error: "La nota no puede superar los 200 caracteres" }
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

  if (!isPlatformAdmin && memberRole !== "owner" && memberRole !== "manager") {
    return { error: "No tenés permisos para editar detalles del equipo" }
  }

  const { data: target } = await supabase
    .from("business_members")
    .select("id, role, user_id")
    .eq("id", memberId)
    .eq("business_id", businessId)
    .maybeSingle()

  if (!target) {
    return { error: "Miembro no encontrado" }
  }

  if (!isPlatformAdmin && memberRole === "manager" && target.role !== "cashier") {
    return {
      error: "Como encargado solo podés editar detalles de usuarios con rol de Cajero.",
    }
  }

  const { error: rpcError } = await supabase.rpc("update_business_member_details", {
    p_business_id: businessId,
    p_member_id: memberId,
    p_display_name: displayName,
    p_phone: phone,
    p_notes: notes,
  })

  if (rpcError) {
    const isMissingRpc =
      rpcError.code === "PGRST202" || rpcError.code === "42883"

    if (isMissingRpc) {
      const { error: updateError } = await supabase
        .from("business_members")
        .update({
          display_name: displayName,
          phone,
          notes,
        })
        .eq("id", memberId)
        .eq("business_id", businessId)

      if (updateError) {
        return {
          error:
            updateError.message || "Error al actualizar los detalles del miembro",
        }
      }
    } else {
      return {
        error: rpcError.message || "Error al actualizar los detalles del miembro",
      }
    }
  }

  revalidatePath("/dashboard/settings/team")
  return {
    success: true,
    data: {
      display_name: displayName,
      phone,
      notes,
    },
  }
}
