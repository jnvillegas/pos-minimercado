"use client"

import React, { useState, useTransition } from "react"
import {
  Users,
  UserPlus,
  Shield,
  Trash2,
  Copy,
  Check,
  X,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Mail,
  Link as LinkIcon,
  Crown,
  Pencil,
  Eye,
  Phone,
  FileText,
  Clock,
  UserCog,
} from "lucide-react"
import {
  createInvitationAction,
  revokeInvitationAction,
  removeTeamMemberAction,
  updateTeamMemberRoleAction,
  updateTeamMemberDetailsAction,
} from "./actions"
import { handleFormEnterNavigation } from "@/lib/utils/form-keyboard"

export interface MemberRecord {
  id: string
  user_id: string
  role: string
  created_at: string
  email?: string
  full_name?: string | null
  display_name?: string | null
  phone?: string | null
  notes?: string | null
  last_sign_in_at?: string | null
}

export interface InvitationRecord {
  id: string
  email: string
  role: string
  token: string
  status: string
  created_at: string
  expires_at: string
}

interface TeamManagerProps {
  initialMembers: MemberRecord[]
  initialInvitations: InvitationRecord[]
  initialNowIso: string
  businessId: string
  currentUserId: string
  currentUserRole: string | null
  canManageAllRoles: boolean
  isPlatformAdmin: boolean
}

export function TeamManager({
  initialMembers,
  initialInvitations,
  initialNowIso,
  businessId,
  currentUserId,
  currentUserRole,
  canManageAllRoles,
  isPlatformAdmin,
}: TeamManagerProps) {
  const [members, setMembers] = useState<MemberRecord[]>(initialMembers)
  const [invitations, setInvitations] = useState<InvitationRecord[]>(initialInvitations)

  // Invite Modal
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false)
  const [emailInput, setEmailInput] = useState("")
  const [roleInput, setRoleInput] = useState<"manager" | "cashier">("cashier")
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null)
  const [inviteModalError, setInviteModalError] = useState<string | null>(null)
  const [copiedToken, setCopiedToken] = useState<string | null>(null)

  // Member Details Modal
  const [selectedMember, setSelectedMember] = useState<MemberRecord | null>(null)
  const [detailDisplayName, setDetailDisplayName] = useState("")
  const [detailPhone, setDetailPhone] = useState("")
  const [detailNotes, setDetailNotes] = useState("")

  // Transitions & Feedback
  const [isPending, startTransition] = useTransition()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const showNotification = (msg: string, isError = false) => {
    if (isError) {
      setErrorMsg(msg)
      setTimeout(() => setErrorMsg(null), 5000)
    } else {
      setSuccessMsg(msg)
      setTimeout(() => setSuccessMsg(null), 4000)
    }
  }

  const [referenceNowMs] = useState(() => new Date(initialNowIso).getTime())

  const formatDate = (dateStr: string) => {
    return new Intl.DateTimeFormat("es-AR", {
      dateStyle: "medium",
      timeZone: "America/Argentina/Buenos_Aires",
    }).format(new Date(dateStr))
  }

  const formatDateTime = (dateStr: string) => {
    return new Intl.DateTimeFormat("es-AR", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Argentina/Buenos_Aires",
    }).format(new Date(dateStr))
  }

  const canEditMemberDetails = (member: MemberRecord) => {
    return (
      canManageAllRoles ||
      (currentUserRole === "manager" && member.role === "cashier")
    )
  }

  const openMemberDetailModal = (member: MemberRecord) => {
    setSelectedMember(member)
    setDetailDisplayName(member.display_name || "")
    setDetailPhone(member.phone || "")
    setDetailNotes(member.notes || "")
  }

  const handleCopyLink = (token: string) => {
    const url = `${window.location.origin}/invite/${token}`
    navigator.clipboard.writeText(url)
    setCopiedToken(token)
    setTimeout(() => setCopiedToken(null), 3000)
    showNotification("Enlace copiado al portapapeles")
  }

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!emailInput.trim()) return

    setInviteModalError(null)
    const effectiveRole: "manager" | "cashier" = canManageAllRoles
      ? roleInput
      : "cashier"

    startTransition(async () => {
      const res = await createInvitationAction(businessId, emailInput.trim(), effectiveRole)
      if (res.error) {
        setInviteModalError(res.error)
      } else {
        const invite = res.data as InvitationRecord
        const replacedId = res.replacedInviteId
        setInvitations((prev) => [
          invite,
          ...prev.filter(
            (i) =>
              i.id !== replacedId &&
              i.email.toLowerCase() !== invite.email.toLowerCase()
          ),
        ])
        const link = `${window.location.origin}/invite/${invite.token}`
        setCreatedInviteUrl(link)
        showNotification(`Invitación generada para ${invite.email}`)
      }
    })
  }

  const handleRevokeInvite = async (inviteId: string) => {
    if (!confirm("¿Estás seguro de revocar esta invitación?")) return

    startTransition(async () => {
      const res = await revokeInvitationAction(inviteId, businessId)
      if (res.error) {
        showNotification(res.error, true)
      } else {
        setInvitations((prev) => prev.filter((i) => i.id !== inviteId))
        showNotification("Invitación revocada")
      }
    })
  }

  const handleRoleChange = async (
    member: MemberRecord,
    newRole: "manager" | "cashier"
  ) => {
    if (member.role === newRole) return

    startTransition(async () => {
      const res = await updateTeamMemberRoleAction(member.id, businessId, newRole)
      if (res.error) {
        showNotification(res.error, true)
      } else {
        setMembers((prev) =>
          prev.map((m) => (m.id === member.id ? { ...m, role: newRole } : m))
        )
        const roleLabel = newRole === "manager" ? "Encargado" : "Cajero"
        showNotification(`Rol actualizado a ${roleLabel}`)
      }
    })
  }

  const handleRemoveMember = async (member: MemberRecord) => {
    if (!confirm("¿Desvincular a este miembro del negocio?")) return

    startTransition(async () => {
      const res = await removeTeamMemberAction(member.id, businessId)
      if (res.error) {
        showNotification(res.error, true)
      } else {
        setMembers((prev) => prev.filter((m) => m.id !== member.id))
        showNotification("Miembro desvinculado correctamente")
      }
    })
  }

  const handleSaveMemberDetails = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedMember) return

    startTransition(async () => {
      const res = await updateTeamMemberDetailsAction(
        businessId,
        selectedMember.id,
        {
          display_name: detailDisplayName,
          phone: detailPhone,
          notes: detailNotes,
        }
      )

      if (res.error) {
        showNotification(res.error, true)
      } else if (res.data) {
        const updatedFields = res.data
        setMembers((prev) =>
          prev.map((m) =>
            m.id === selectedMember.id
              ? {
                  ...m,
                  display_name: updatedFields.display_name,
                  phone: updatedFields.phone,
                  notes: updatedFields.notes,
                }
              : m
          )
        )
        setSelectedMember(null)
        showNotification("Detalles del miembro actualizados")
      }
    })
  }

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "owner":
        return {
          label: "Dueño",
          color: "bg-[#FE9820]/15 text-[#FE9820] border-[#FE9820]/30",
          icon: Crown,
        }
      case "manager":
        return {
          label: "Encargado",
          color: "bg-blue-500/15 text-blue-400 border-blue-500/30",
          icon: Shield,
        }
      case "cashier":
        return {
          label: "Cajero",
          color: "bg-neutral-100 text-neutral-700 border-neutral-200",
          icon: Users,
        }
      default:
        return {
          label: role,
          color: "bg-neutral-100 text-neutral-500 border-neutral-200",
          icon: Users,
        }
    }
  }

  return (
    <div className="space-y-6">
      {/* Toast Notifications */}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="hover:text-[#1F1F1F]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="hover:text-[#1F1F1F]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header and Invite Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-[#1F1F1F]">
              Equipo y Permisos (RBAC)
            </h1>
            {isPlatformAdmin && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-700 border border-amber-500/30">
                Soporte
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-400 mt-0.5">
            Administrá cajeros y encargados. Los cajeros no pueden ver costos, márgenes ni reportes.
          </p>
        </div>

        <button
          onClick={() => {
            setCreatedInviteUrl(null)
            setInviteModalError(null)
            setEmailInput("")
            setRoleInput("cashier")
            setIsInviteModalOpen(true)
          }}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-bold text-xs shadow-md shadow-amber-500/20 flex items-center gap-2 transition-all"
        >
          <UserPlus className="w-4 h-4 stroke-[3]" />
          <span>{canManageAllRoles ? "+ Invitar Empleado" : "+ Invitar Cajero"}</span>
        </button>
      </div>

      {/* Active Team Members Card */}
      <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#FE9820]" />
            <h3 className="font-bold text-[#1F1F1F] text-base">Miembros Activos</h3>
          </div>
          <span className="text-xs text-neutral-500">{members.length} miembros</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/60 text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
                <th className="py-3 px-4">Usuario / Email</th>
                <th className="py-3 px-4">Rol Asignado</th>
                <th className="py-3 px-4">Fecha de Ingreso</th>
                <th className="py-3 px-4 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/60">
              {members.map((m) => {
                const badge = getRoleBadge(m.role)
                const BadgeIcon = badge.icon
                const isSelf = m.user_id === currentUserId
                const isOwner = m.role === "owner"
                const canModifyMember = canManageAllRoles && !isOwner && !isSelf
                const canEditDetails = canEditMemberDetails(m)
                const primaryLabel =
                  m.display_name ||
                  m.full_name ||
                  m.email ||
                  `Usuario #${m.user_id.substring(0, 8)}`
                const displayInitial = primaryLabel.charAt(0).toUpperCase()
                const showSecondaryEmail = Boolean(m.email && m.email !== primaryLabel)

                return (
                  <tr key={m.id} className="hover:bg-neutral-100/40 transition-colors">
                    <td className="py-3.5 px-4 font-medium text-[#1F1F1F] flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[#FE9820]/10 border border-[#FE9820]/20 flex items-center justify-center text-xs font-bold text-[#FE9820] flex-shrink-0 mt-0.5">
                        {displayInitial}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="truncate">{primaryLabel}</p>
                          {isSelf && (
                            <span className="text-[10px] text-amber-500 font-semibold">
                              (Tu cuenta actual)
                            </span>
                          )}
                        </div>
                        {showSecondaryEmail && (
                          <p className="text-xs text-neutral-500 font-normal truncate">
                            {m.email}
                          </p>
                        )}
                        {(m.phone || m.notes) && (
                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            {m.phone && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 text-[10px] font-normal">
                                <Phone className="w-2.5 h-2.5" />
                                {m.phone}
                              </span>
                            )}
                            {m.notes && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 text-[10px] font-normal max-w-[220px] truncate">
                                <FileText className="w-2.5 h-2.5 flex-shrink-0" />
                                <span className="truncate">{m.notes}</span>
                              </span>
                            )}
                          </div>
                        )}
                        <p className="text-[11px] text-neutral-400 font-normal flex items-center gap-1">
                          <Clock className="w-3 h-3 flex-shrink-0" />
                          <span>
                            {m.last_sign_in_at
                              ? `Último acceso: ${formatDateTime(m.last_sign_in_at)}`
                              : "Sin ingresos"}
                          </span>
                        </p>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      {canModifyMember ? (
                        <select
                          aria-label={`Cambiar rol de ${m.email || primaryLabel}`}
                          value={m.role === "manager" ? "manager" : "cashier"}
                          disabled={isPending}
                          onChange={(e) =>
                            handleRoleChange(m, e.target.value as "manager" | "cashier")
                          }
                          className="px-2.5 py-1 rounded-lg bg-neutral-50 border border-neutral-200 text-xs font-semibold text-neutral-800 focus:outline-none focus:border-[#FE9820] disabled:opacity-50"
                        >
                          <option value="cashier">Cajero</option>
                          <option value="manager">Encargado</option>
                        </select>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border ${badge.color}`}
                        >
                          <BadgeIcon className="w-3.5 h-3.5" />
                          <span>{badge.label}</span>
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-xs text-neutral-400">
                      {formatDate(m.created_at)}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openMemberDetailModal(m)}
                          disabled={isPending}
                          title={canEditDetails ? "Editar / Ver detalle" : "Ver detalle"}
                          className="p-1.5 rounded-lg text-neutral-500 hover:text-[#FE9820] hover:bg-neutral-100 transition-colors"
                        >
                          {canEditDetails ? (
                            <Pencil className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                        {canModifyMember && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m)}
                            disabled={isPending}
                            title="Desvincular miembro"
                            className="p-1.5 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-neutral-100 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pending Invitations Card */}
      {invitations.length > 0 && (
        <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden shadow-sm">
          <div className="p-4 border-b border-neutral-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-blue-400" />
              <h3 className="font-bold text-[#1F1F1F] text-base">Invitaciones Pendientes</h3>
            </div>
            <span className="text-xs text-neutral-500">{invitations.length} pendientes</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/60 text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
                  <th className="py-3 px-4">Correo Invitado</th>
                  <th className="py-3 px-4">Rol Ofrecido</th>
                  <th className="py-3 px-4">Enlace de Aceptación</th>
                  <th className="py-3 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/60">
                {invitations.map((inv) => {
                  const badge = getRoleBadge(inv.role)
                  const isCopied = copiedToken === inv.token
                  const canRevoke = canManageAllRoles || inv.role === "cashier"
                  const isExpired = new Date(inv.expires_at).getTime() <= referenceNowMs

                  return (
                    <tr key={inv.id} className="hover:bg-neutral-100/40 transition-colors">
                      <td className="py-3.5 px-4 font-medium text-[#1F1F1F]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{inv.email}</span>
                          {isExpired && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-red-500/10 text-red-600 border border-red-500/20">
                              Expirada
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border ${badge.color}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {canRevoke ? (
                          <button
                            onClick={() => handleCopyLink(inv.token)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-50 border border-neutral-200 hover:border-neutral-300 text-xs font-mono text-neutral-700 transition-colors"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-neutral-500" />
                            )}
                            <span>{isCopied ? "¡Copiado!" : "Copiar Enlace"}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-neutral-400">-</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        {canRevoke ? (
                          <button
                            onClick={() => handleRevokeInvite(inv.id)}
                            disabled={isPending}
                            title="Revocar invitación"
                            className="p-1.5 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-neutral-100 transition-colors text-xs"
                          >
                            Revocar
                          </button>
                        ) : (
                          <span className="text-xs text-neutral-400">-</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Invite Staff */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#FE9820]" />
                <h3 className="font-bold text-[#1F1F1F] text-base">Invitar Empleado</h3>
              </div>
              <button
                onClick={() => setIsInviteModalOpen(false)}
                className="text-neutral-400 hover:text-[#1F1F1F]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {createdInviteUrl ? (
              <div className="space-y-4 py-2">
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 text-xs space-y-1">
                  <p className="font-bold">¡Invitación generada con éxito!</p>
                  <p>Compartile este enlace a tu empleado para que se sume al negocio:</p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={createdInviteUrl}
                    className="flex-1 px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 font-mono text-xs text-[#1F1F1F]"
                  />
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(createdInviteUrl)
                      showNotification("Enlace copiado")
                    }}
                    className="px-3 py-2 rounded-xl bg-[#FE9820] hover:bg-[#FE9820]/90 text-neutral-950 font-bold text-xs"
                  >
                    Copiar
                  </button>
                </div>

                <button
                  onClick={() => setIsInviteModalOpen(false)}
                  className="w-full py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold text-xs border border-neutral-200"
                >
                  Finalizar
                </button>
              </div>
            ) : (
              <form onSubmit={handleCreateInvite} onKeyDown={handleFormEnterNavigation} className="space-y-4">
                {inviteModalError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                    <span>{inviteModalError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Correo Electrónico del Empleado *
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      autoFocus
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value)
                        if (inviteModalError) setInviteModalError(null)
                      }}
                      placeholder="empleado@gmail.com"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#1F1F1F] placeholder-neutral-500 focus:outline-none focus:border-[#FE9820]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Rol en el Negocio
                  </label>
                  <select
                    value={canManageAllRoles ? roleInput : "cashier"}
                    onChange={(e) => setRoleInput(e.target.value as "manager" | "cashier")}
                    className="w-full px-3 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-800 focus:outline-none focus:border-[#FE9820]"
                  >
                    <option value="cashier">
                      Cajero (Solo cobra en POS y opera caja; costos ocultos)
                    </option>
                    <option value="manager" disabled={!canManageAllRoles}>
                      Encargado (Administra catálogo, costos, inventario y movimientos)
                    </option>
                  </select>
                  {!canManageAllRoles && (
                    <p className="text-[11px] text-neutral-500 mt-1.5">
                      Solo el dueño o soporte puede invitar encargados.
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsInviteModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-neutral-200 text-neutral-400 hover:text-[#1F1F1F] text-xs"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-bold text-xs shadow-md shadow-amber-500/20 disabled:opacity-50 flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
                  >
                    {isPending ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LinkIcon className="w-3.5 h-3.5" />
                    )}
                    <span>Generar Enlace</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal: Member Details / Edit */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <div className="flex items-center gap-2">
                <UserCog className="w-5 h-5 text-[#FE9820]" />
                <h3 className="font-bold text-[#1F1F1F] text-base">
                  Detalle del Miembro
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                className="text-neutral-400 hover:text-[#1F1F1F]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Read-only account info */}
            <div className="rounded-xl bg-neutral-50 border border-neutral-200 p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-500">Correo</span>
                <span className="font-medium text-[#1F1F1F] truncate">
                  {selectedMember.email || "No disponible"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-500">Nombre en perfil Auth</span>
                <span className="font-medium text-[#1F1F1F] truncate">
                  {selectedMember.full_name || "No definido"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-500">ID de usuario</span>
                <span className="font-mono text-[11px] text-neutral-600 truncate">
                  {selectedMember.user_id}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-500">Fecha de ingreso</span>
                <span className="font-medium text-[#1F1F1F]">
                  {formatDate(selectedMember.created_at)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-neutral-500">Último acceso</span>
                <span className="font-medium text-[#1F1F1F]">
                  {selectedMember.last_sign_in_at
                    ? formatDateTime(selectedMember.last_sign_in_at)
                    : "Nunca ingresó"}
                </span>
              </div>
            </div>

            <form
              onSubmit={handleSaveMemberDetails}
              onKeyDown={handleFormEnterNavigation}
              className="space-y-3.5"
            >
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nombre / Alias en el comercio
                </label>
                <input
                  type="text"
                  maxLength={80}
                  disabled={!canEditMemberDetails(selectedMember) || isPending}
                  value={detailDisplayName}
                  onChange={(e) => setDetailDisplayName(e.target.value)}
                  placeholder="Ej: Lidia Coronel - Caja 1"
                  className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#1F1F1F] placeholder-neutral-400 focus:outline-none focus:border-[#FE9820] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Teléfono
                </label>
                <input
                  type="text"
                  maxLength={32}
                  disabled={!canEditMemberDetails(selectedMember) || isPending}
                  value={detailPhone}
                  onChange={(e) => setDetailPhone(e.target.value)}
                  placeholder="Ej: 381 555-1234"
                  className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#1F1F1F] placeholder-neutral-400 focus:outline-none focus:border-[#FE9820] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nota / Referencia
                </label>
                <textarea
                  rows={2}
                  maxLength={200}
                  disabled={!canEditMemberDetails(selectedMember) || isPending}
                  value={detailNotes}
                  onChange={(e) => setDetailNotes(e.target.value)}
                  placeholder="Ej: Turno tarde, Caja 2"
                  className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#1F1F1F] placeholder-neutral-400 focus:outline-none focus:border-[#FE9820] disabled:opacity-60 resize-none"
                />
              </div>

              {!canEditMemberDetails(selectedMember) && (
                <p className="text-[11px] text-neutral-500">
                  Solo lectura: como encargado solo podés editar detalles de cajeros.
                </p>
              )}

              <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedMember(null)}
                  className="px-4 py-2 rounded-xl border border-neutral-200 text-neutral-500 hover:text-[#1F1F1F] text-xs"
                >
                  {canEditMemberDetails(selectedMember) ? "Cancelar" : "Cerrar"}
                </button>
                {canEditMemberDetails(selectedMember) && (
                  <button
                    type="submit"
                    disabled={isPending}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-bold text-xs shadow-md shadow-amber-500/20 disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {isPending && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>Guardar cambios</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
