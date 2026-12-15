import React from "react"
import Link from "next/link"
import { connection } from "next/server"
import { ArrowLeft, Users, Building2 } from "lucide-react"
import { getActiveBusinessContext } from "@/lib/auth/business-context"
import { DeleteBusinessCard } from "./delete-business-card"

export const instant = false

export default async function SettingsPlaceholderPage() {
  await connection()
  const { business, role, isPlatformAdmin } = await getActiveBusinessContext()
  const canAccessTeam =
    isPlatformAdmin || role === "owner" || role === "manager"

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1E293B] tracking-tight">Configuración del Comercio</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Ajustes generales del negocio, datos de facturación y administración de empleados.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {canAccessTeam && (
          <Link
            href="/dashboard/settings/team"
            className="p-6 rounded-2xl bg-white border border-slate-200 hover:border-[#1663A8]/50 transition-all space-y-3 group"
          >
            <div className="w-10 h-10 rounded-xl bg-[#1663A8]/10 border border-[#1663A8]/25 flex items-center justify-center text-[#1663A8] group-hover:scale-105 transition-transform">
              <Users className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-semibold text-[#1E293B] group-hover:text-[#1663A8] transition-colors">
              Equipo y Permisos
            </h2>
            <p className="text-sm text-[#64748B]">
              Invitá a cajeros y encargados asignando roles con permisos restringidos (RBAC).
            </p>
            <span className="text-xs text-[#1663A8] font-semibold block pt-2">
              Administrar equipo →
            </span>
          </Link>
        )}

        <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-[#5AB4F5]/15 border border-[#5AB4F5]/35 flex items-center justify-center text-[#1663A8]">
            <Building2 className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold text-[#1E293B]">Datos del Negocio</h2>
          <p className="text-sm text-[#64748B]">
            Modificá el nombre comercial, rubro principal y moneda predeterminada (ARS/USD).
          </p>
          <span className="text-xs text-[#1663A8] font-semibold block pt-2">
            Configuración general
          </span>
        </div>
      </div>

      {role === "owner" && (
        <DeleteBusinessCard businessId={business.id} businessName={business.name} />
      )}

      <div className="pt-4">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-medium text-[#64748B] hover:text-[#1E293B] hover:border-slate-300 transition-all shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al Panel Principal
        </Link>
      </div>
    </div>
  )
}
