"use client"

import React, { useActionState, useState } from "react"
import Link from "next/link"
import { signInAction } from "@/app/(auth)/actions"
import { AuthSwitchLink } from "@/components/auth/auth-switch-link"
import { NextRedirectField } from "@/components/auth/next-redirect-field"
import { PrefilledEmailInput } from "@/components/auth/prefilled-email-input"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Eye, EyeOff, Loader2 } from "lucide-react"
import { handleFormEnterNavigation } from "@/lib/utils/form-keyboard"

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [state, formAction, isPending] = useActionState(
    async (_prevState: { error?: string } | null, formData: FormData) => {
      return await signInAction(formData)
    },
    null
  )

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-[#1E293B]">
          Bienvenido de nuevo
        </h1>
        <p className="text-xs text-[#64748B]">
          Ingresá a tu cuenta Punto Express para continuar operando.
        </p>
      </div>

      <form action={formAction} onKeyDown={handleFormEnterNavigation} className="space-y-4">
        <NextRedirectField />
        {state?.error && (
          <div className="p-3 text-xs font-medium rounded-xl bg-red-50 border border-red-200 text-red-700">
            {state.error}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-xs font-semibold text-neutral-700">
            Correo electrónico
          </Label>
          <PrefilledEmailInput
            id="email"
            name="email"
            placeholder="Ingresá tu correo"
            required
            autoComplete="email"
            className="h-11 rounded-xl border-slate-200 bg-white text-sm text-[#1E293B] placeholder:text-[#64748B]/70 focus:border-[#1663A8] focus:ring-[#1663A8]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="password" className="text-xs font-semibold text-neutral-700">
              Contraseña
            </Label>
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-[#1663A8] hover:text-[#0C3359] transition-colors"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              placeholder="Ingresá tu contraseña"
              required
              autoComplete="current-password"
              className="h-11 rounded-xl border-slate-200 bg-white pr-10 text-sm text-[#1E293B] placeholder:text-[#64748B]/70 focus:border-[#1663A8] focus:ring-[#1663A8]"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          disabled={isPending}
          className="w-full h-11 rounded-xl bg-[#1663A8] hover:bg-[#12518A] focus-visible:ring-[#0C3359] text-white font-semibold text-sm shadow-sm transition-all cursor-pointer mt-2"
        >
          {isPending ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Iniciando sesión...
            </>
          ) : (
            "Iniciar Sesión"
          )}
        </Button>
      </form>

      <p className="text-xs text-center text-[#64748B]">
        ¿No tenés una cuenta?{" "}
        <AuthSwitchLink
          href="/register"
          className="text-[#1663A8] hover:text-[#0C3359] font-semibold transition-colors"
        >
          Registrate acá
        </AuthSwitchLink>
      </p>
    </div>
  )
}
