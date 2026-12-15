import React from "react"
import { connection } from "next/server"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { getActiveBusinessContext } from "@/lib/auth/business-context"
import {
  TeamManager,
  MemberRecord,
  InvitationRecord,
} from "./team-manager"

export const instant = false

export default async function TeamSettingsPage() {
  await connection()
  const { user, business, role, isPlatformAdmin } =
    await getActiveBusinessContext()

  // RBAC: allow platform admins, owners, and managers; redirect cashiers
  if (!isPlatformAdmin && role !== "owner" && role !== "manager") {
    redirect("/dashboard")
  }

  const supabase = await createClient()

  // Fetch team members (via RPC for real emails/names, with graceful fallback) and pending invitations in parallel
  const [rpcMembersRes, invitationsRes] = await Promise.all([
    supabase.rpc("list_business_team_members", {
      p_business_id: business.id,
    }),
    supabase
      .from("business_invitations")
      .select("id, email, role, token, status, created_at, expires_at")
      .eq("business_id", business.id)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
  ])

  let teamMembers: MemberRecord[] = []

  if (!rpcMembersRes.error && Array.isArray(rpcMembersRes.data)) {
    teamMembers = rpcMembersRes.data.map((m) => ({
      id: m.id,
      user_id: m.user_id,
      role: m.role,
      created_at: m.created_at,
      email: m.email || (m.user_id === user.id ? user.email : undefined),
      full_name: m.full_name || null,
      display_name: m.display_name || null,
      phone: m.phone || null,
      notes: m.notes || null,
      last_sign_in_at: m.last_sign_in_at || null,
    }))
  } else {
    // Graceful fallback if the RPC migration has not been applied yet
    const { data: rawMembers } = await supabase
      .from("business_members")
      .select("id, user_id, role, created_at")
      .eq("business_id", business.id)
      .order("created_at", { ascending: true })

    teamMembers = (rawMembers || []).map((m) => ({
      id: m.id,
      user_id: m.user_id,
      role: m.role,
      created_at: m.created_at,
      email: m.user_id === user.id ? user.email : undefined,
      full_name: null,
      display_name: null,
      phone: null,
      notes: null,
      last_sign_in_at: null,
    }))
  }

  const teamInvitations: InvitationRecord[] = (invitationsRes.data || []).map((inv) => ({
    id: inv.id,
    email: inv.email,
    role: inv.role,
    token: inv.token,
    status: inv.status,
    created_at: inv.created_at,
    expires_at: inv.expires_at,
  }))

  const canManageAllRoles = isPlatformAdmin || role === "owner"
  const initialNowIso = new Date().toISOString()

  return (
    <TeamManager
      initialMembers={teamMembers}
      initialInvitations={teamInvitations}
      initialNowIso={initialNowIso}
      businessId={business.id}
      currentUserId={user.id}
      currentUserRole={role}
      canManageAllRoles={canManageAllRoles}
      isPlatformAdmin={isPlatformAdmin}
    />
  )
}
