"use client"

import React, { Suspense, useActionState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { forgotPasswordAction } from "@/app/(auth)/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CheckCircle2, Loader2 } from "lucide-react"
import { handleFormEnterNavigation } from "@/lib/utils/form-keyboard"

function RecoveryLinkStatusBanner() {
  const searchParams = useSearchParams()
  const errorParam = searchParams.get("error")
  if (!errorParam) return null

  return (
    <div className="p-3 text-xs font-medium rounded-xl bg-red-50 border border-red-200 text-red-700">
      El enlace de recuperación expiró o ya fue utilizado. Solicitá uno nuevo acá.
    </div>
  )
}

export default function ForgotPasswordPage() {
  const [state, formAction, isPending] = useActionState(
    async (
      _prevState: { error?: string; success?: boolean; message?: string } | null,
      formData: FormData
    ) => {
      return await forgotPasswordAction(formData)
    },
    null
  )

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
          Recuperar contraseña
        </h1>
        <p className="text-xs text-[#64748B]">
          Ingresá tu correo y te enviaremos un enlace para restablecerla.
        </p>
      </div>

      <form action={formAction} onKeyDown={handleFormEnterNavigation} className="space-y-4">
        {!state?.error && !state?.success && (
          <Suspense fallback={null}>
            <RecoveryLinkStatusBanner />
          </Suspense>
        )}

        {state?.error && (
          <div className="p-3 text-xs font-medium rounded-xl bg-red-50 border border-red-200 text-red-700">
            {state.error}
          </div>
        )}

        {state?.success && (
          <div className="p-3 text-xs font-medium rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            <span>{state.message}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-xs font-semibold text-neutral-700">
            Correo electrónico
          </Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="Ingresá tu correo"
            required
            autoComplete="email"
            className="h-11 rounded-xl border-slate-200 bg-white text-sm text-[#1E293B] placeholder:text-[#64748B]/70 focus:border-[#1663A8] focus:ring-[#1663A8]"
          />
        </div>

        <Button
          type="submit"
          disabled={isPending}
          className="w-full h-11 rounded-xl bg-[#1663A8] hover:bg-[#12518A] focus-visible:ring-[#0C3359] text-white font-semibold text-sm shadow-sm transition-all cursor-pointer mt-2"
        >
          {isPending ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Enviando enlace...
            </>
          ) : (
            "Enviar enlace de recuperación"
          )}
        </Button>
      </form>

      <p className="text-xs text-center text-[#64748B]">
        <Link
          href="/login"
          className="text-[#1663A8] hover:text-[#0C3359] font-semibold transition-colors"
        >
          Volver a Iniciar Sesión
        </Link>
      </p>
    </div>
  )
}
