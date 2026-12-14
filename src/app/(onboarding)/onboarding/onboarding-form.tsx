"use client"

import React, { useState, useActionState } from "react"
import { createBusinessOnboardingAction } from "@/app/(onboarding)/actions"
import { signOutAction } from "@/app/(auth)/actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Loader2, ArrowRight, Check, ShoppingCart, Shirt, UtensilsCrossed, LogOut } from "lucide-react"
import { VERTICAL_OPTIONS, VERTICAL_THEMES, BusinessVertical } from "@/lib/theme/business-theme"
import { handleFormEnterNavigation } from "@/lib/utils/form-keyboard"

const VERTICAL_ICONS: Record<BusinessVertical, React.ElementType> = {
  minimarket: ShoppingCart,
  clothing: Shirt,
  food: UtensilsCrossed,
}

export function OnboardingForm({ userEmail }: { userEmail: string }) {
  const [selectedVertical, setSelectedVertical] = useState<BusinessVertical>("minimarket")
  const [currency, setCurrency] = useState<"ARS" | "USD">("ARS")

  const [state, formAction, isPending] = useActionState(
    async (_prevState: { error?: string } | null, formData: FormData) => {
      return await createBusinessOnboardingAction(formData)
    },
    null
  )

  const activeOption = VERTICAL_OPTIONS.find((v) => v.id === selectedVertical) || VERTICAL_OPTIONS[0]

  return (
    <Card className="border-slate-700/80 bg-[#0C3359]/95 text-slate-100 backdrop-blur shadow-2xl max-w-2xl mx-auto">
      <CardHeader className="space-y-1">
        <CardTitle className="text-2xl font-bold text-white">Configurá tu nuevo negocio</CardTitle>
        <CardDescription className="text-slate-300">
          Asociado a tu cuenta <span className="text-[#5AB4F5] font-semibold">{userEmail}</span>. Elegí el rubro para adaptar Punto Express a tu medida.
        </CardDescription>
      </CardHeader>

      <form action={formAction} onKeyDown={handleFormEnterNavigation}>
        <CardContent className="space-y-6">
          {state?.error && (
            <div className="p-3 text-sm rounded-lg bg-red-950/60 border border-red-800 text-red-200">
              {state.error}
            </div>
          )}

          {/* Business Name */}
          <div className="space-y-2">
            <Label htmlFor="name" className="text-slate-200 font-medium">
              Nombre del comercio / marca <span className="text-[#5AB4F5]">*</span>
            </Label>
            <Input
              id="name"
              name="name"
              type="text"
              placeholder={VERTICAL_THEMES[selectedVertical].placeholders.storeName}
              required
              className="border-slate-700 bg-slate-950/70 text-white placeholder:text-slate-400 text-base h-11 focus:border-[#5AB4F5] focus:ring-[#5AB4F5]"
              autoFocus
            />
          </div>

          {/* Rubro / Vertical Selection Cards */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label className="text-slate-200 font-medium">
                ¿Qué tipo de negocio vas a gestionar? <span className="text-[#5AB4F5]">*</span>
              </Label>
              <span className="text-xs text-slate-300">Personaliza el flujo del POS</span>
            </div>

            {/* Hidden industry input for server action */}
            <input type="hidden" name="industry" value={activeOption.name} />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {VERTICAL_OPTIONS.map((opt) => {
                const Icon = VERTICAL_ICONS[opt.id]
                const isSelected = selectedVertical === opt.id

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedVertical(opt.id)}
                    className={`relative p-4 rounded-xl border text-left transition-all flex flex-col justify-between cursor-pointer group ${
                      isSelected
                        ? "border-[#5AB4F5] bg-[#1663A8]/25 ring-2 ring-[#5AB4F5]/50"
                        : "border-slate-700/80 bg-slate-950/50 hover:border-slate-600 hover:bg-slate-950/75"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                            isSelected
                              ? "bg-[#1663A8] text-white shadow-xs"
                              : "bg-slate-900 text-slate-400 group-hover:text-white"
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>

                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                            isSelected
                              ? "border-[#5AB4F5] bg-[#5AB4F5] text-[#0C3359]"
                              : "border-slate-600 bg-transparent"
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </div>

                      <h4
                        className={`font-bold text-sm mb-1 ${
                          isSelected ? "text-white" : "text-slate-200"
                        }`}
                      >
                        {opt.shortLabel}
                      </h4>
                      <p className="text-xs text-slate-300 leading-snug line-clamp-3">
                        {opt.description}
                      </p>
                    </div>

                    <div className="pt-3 mt-3 border-t border-slate-700/70 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#5AB4F5]" />
                      <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
                        Punto Express
                      </span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Default Currency */}
          <div className="space-y-2">
            <Label className="text-slate-200 font-medium">
              Moneda predeterminada <span className="text-[#5AB4F5]">*</span>
            </Label>
            <input type="hidden" name="currency" value={currency} />
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setCurrency("ARS")}
                className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  currency === "ARS"
                    ? "border-[#5AB4F5] bg-[#1663A8]/25 text-white ring-1 ring-[#5AB4F5]"
                    : "border-slate-700/80 bg-slate-950/50 text-slate-300 hover:border-slate-600"
                }`}
              >
                <div>
                  <div className="font-bold text-sm">Pesos Argentinos ($)</div>
                  <div className="text-xs text-slate-300">ARS</div>
                </div>
                {currency === "ARS" && <Check className="w-4 h-4 text-[#5AB4F5]" />}
              </button>

              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={`flex items-center justify-between p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  currency === "USD"
                    ? "border-[#5AB4F5] bg-[#1663A8]/25 text-white ring-1 ring-[#5AB4F5]"
                    : "border-slate-700/80 bg-slate-950/50 text-slate-300 hover:border-slate-600"
                }`}
              >
                <div>
                  <div className="font-bold text-sm">Dólares ($)</div>
                  <div className="text-xs text-slate-300">USD</div>
                </div>
                {currency === "USD" && <Check className="w-4 h-4 text-[#5AB4F5]" />}
              </button>
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col space-y-3 pt-2">
          <Button
            type="submit"
            disabled={isPending}
            className="w-full font-bold h-12 text-base text-white bg-[#1663A8] hover:bg-[#12518A] shadow-lg shadow-[#1663A8]/25 transition-all cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creando tu {activeOption.shortLabel}...
              </>
            ) : (
              <>
                Continuar al Dashboard
                <ArrowRight className="w-4 h-4 ml-2" />
              </>
            )}
          </Button>

          <p className="text-xs text-center text-neutral-400">
            Quedarás registrado como <span className="text-neutral-200 font-semibold">Dueño (Owner)</span> con acceso total y control exclusivo.
          </p>
        </CardFooter>
      </form>

      <div className="px-6 pb-5 pt-1 flex justify-center border-t border-neutral-800/80">
        <form action={signOutAction}>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors py-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Cerrar sesión / Cambiar de cuenta</span>
          </button>
        </form>
      </div>
    </Card>
  )
}
