"use client"

import React, { useEffect, useState } from "react"
import { Download, Share, X } from "lucide-react"

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>
}

const DISMISS_STORAGE_KEY = "punto_express_pwa_dismissed_until"
const VISIT_COUNT_KEY = "punto_express_pwa_visit_count"
const SESSION_COUNTED_KEY = "punto_express_pwa_session_counted"
const MIN_VISITS_BEFORE_PROMPT = 2
const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)
  const [showIosHint, setShowIosHint] = useState(false)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return

    // Do not show if already running as an installed standalone PWA
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)

    if (isStandalone) return

    // Track distinct authenticated dashboard sessions and require returning usage
    let visitCount = 0
    try {
      visitCount = Number(localStorage.getItem(VISIT_COUNT_KEY) || "0")
      if (!sessionStorage.getItem(SESSION_COUNTED_KEY)) {
        visitCount += 1
        localStorage.setItem(VISIT_COUNT_KEY, String(visitCount))
        sessionStorage.setItem(SESSION_COUNTED_KEY, "1")
      }

      if (visitCount < MIN_VISITS_BEFORE_PROMPT) return

      // Respect user dismissal cooldown
      const dismissedUntil = Number(localStorage.getItem(DISMISS_STORAGE_KEY) || "0")
      if (dismissedUntil > Date.now()) return
    } catch {
      return
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
      setShowIosHint(false)
      setIsVisible(true)
    }

    const handleAppInstalled = () => {
      setDeferredPrompt(null)
      setIsVisible(false)
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
    window.addEventListener("appinstalled", handleAppInstalled)

    // Detect iOS Safari (does not fire beforeinstallprompt)
    const ua = window.navigator.userAgent
    const isIos = /iPad|iPhone|iPod/.test(ua)
    const isWebKit = /WebKit/.test(ua)
    const isOtherIosBrowser = /CriOS|FxiOS|OPiOS|EdgiOS/.test(ua)
    if (isIos && isWebKit && !isOtherIosBrowser) {
      setShowIosHint(true)
      setIsVisible(true)
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
      window.removeEventListener("appinstalled", handleAppInstalled)
    }
  }, [])

  const handleDismiss = () => {
    setIsVisible(false)
    try {
      localStorage.setItem(
        DISMISS_STORAGE_KEY,
        String(Date.now() + DISMISS_DURATION_MS)
      )
    } catch {
      // Non-blocking
    }
  }

  const handleInstall = async () => {
    if (!deferredPrompt) return
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null)
      setIsVisible(false)
    }
  }

  if (!isVisible) return null

  return (
    <div
      role="dialog"
      aria-label="Instalar Punto Express"
      className="fixed bottom-24 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 animate-in fade-in slide-in-from-bottom-4 duration-200 print:hidden"
    >
      <div className="rounded-2xl bg-white border border-slate-200 shadow-2xl shadow-[#0C3359]/15 p-4 flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-[#1663A8]/10 border border-[#1663A8]/20 text-[#1663A8] flex items-center justify-center shrink-0">
          {showIosHint ? (
            <Share className="w-5 h-5" />
          ) : (
            <Download className="w-5 h-5" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-[#0C3359] leading-tight">
                Instalar Punto Express
              </p>
              <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                {showIosHint
                  ? "Tocá Compartir y elegí \"Agregar a inicio\" para abrirla en pantalla completa."
                  : "Agregá la app a tu pantalla de inicio para cobrar más rápido y sin barra del navegador."}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Cerrar aviso de instalación"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!showIosHint && deferredPrompt && (
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleInstall}
                className="px-3.5 py-1.5 rounded-lg bg-[#1663A8] hover:bg-[#12518A] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                Instalar App
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#1E293B] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Ahora no
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
