"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/validations/auth"

function formatAuthError(message: string): string {
  if (message.toLowerCase().includes("fetch failed")) {
    return "No se pudo conectar con Supabase. Configurá las credenciales reales de tu proyecto (URL y ANON_KEY) en el archivo .env.local"
  }
  if (message === "Invalid login credentials") {
    return "Correo o contraseña incorrectos"
  }
  if (message.toLowerCase().includes("already registered")) {
    return "Este correo ya se encuentra registrado"
  }
  if (message.toLowerCase().includes("signups not allowed")) {
    return "El registro está deshabilitado en Supabase. Activá 'Allow new users to sign up' en Authentication → Providers / Sign In & Up."
  }
  if (message.toLowerCase().includes("email not confirmed")) {
    return "Tu correo todavía no fue confirmado. Revisá tu casilla de entrada o spam."
  }
  if (
    message.toLowerCase().includes("rate limit") ||
    message.toLowerCase().includes("for security purposes")
  ) {
    return "Demasiados intentos seguidos. Esperá un minuto e intentá nuevamente."
  }
  return message
}

async function getRequestOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")
  }

  const headersList = await headers()
  const rawForwardedProto = headersList.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase()
  const safeProto = rawForwardedProto === "http" || rawForwardedProto === "https" ? rawForwardedProto : null

  const forwardedHost = headersList.get("x-forwarded-host")?.split(",")[0]?.trim()
  if (forwardedHost) {
    return `${safeProto || "https"}://${forwardedHost}`
  }

  const host = headersList.get("host")?.split(",")[0]?.trim()
  if (host) {
    const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1")
    return `${safeProto || (isLocal ? "http" : "https")}://${host}`
  }

  return "http://localhost:3000"
}

function getSafeRelativeNext(rawNext: FormDataEntryValue | null): string | null {
  if (typeof rawNext !== "string") return null
  const trimmed = rawNext.trim()
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return null
  }
  return trimmed
}

export async function signInAction(formData: FormData) {
  const rawData = {
    email: formData.get("email"),
    password: formData.get("password"),
  }

  const parsed = loginSchema.safeParse(rawData)
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Datos inválidos",
    }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  })

  if (error) {
    return {
      error: formatAuthError(error.message),
    }
  }

  if (!data.user) {
    return { error: "No se pudo iniciar sesión" }
  }

  // Check if user has an associated business
  const { count } = await supabase
    .from("business_members")
    .select("id", { count: "exact", head: true })
    .eq("user_id", data.user.id)

  revalidatePath("/", "layout")

  const safeNext = getSafeRelativeNext(formData.get("next"))
  if (safeNext) {
    redirect(safeNext)
  }

  if (!count || count === 0) {
    redirect("/onboarding")
  }

  redirect("/dashboard")
}

export async function signUpAction(formData: FormData) {
  const rawData = {
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  }

  const parsed = registerSchema.safeParse(rawData)
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Datos inválidos",
    }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
  })

  if (error) {
    return {
      error: formatAuthError(error.message),
    }
  }

  // Supabase returns an empty identities array without error when email already exists
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return {
      error: "Este correo ya se encuentra registrado. Iniciá sesión con tu cuenta.",
    }
  }

  let activeSession = data.session

  // Fallback: attempt immediate sign-in in case signUp omitted session despite email confirmation being off
  if (!activeSession) {
    const signInRes = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    })
    if (signInRes.data?.session) {
      activeSession = signInRes.data.session
    }
  }

  revalidatePath("/", "layout")

  if (activeSession) {
    const safeNext = getSafeRelativeNext(formData.get("next"))
    redirect(safeNext || "/onboarding")
  }

  return {
    success: true,
    message: "Cuenta creada. Revisá tu correo para confirmar tu registro.",
  }
}

export async function signOutAction() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  revalidatePath("/", "layout")
  redirect("/login")
}

export async function forgotPasswordAction(formData: FormData) {
  const rawData = {
    email: formData.get("email"),
  }

  const parsed = forgotPasswordSchema.safeParse(rawData)
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Datos inválidos",
    }
  }

  const origin = await getRequestOrigin()
  const supabase = await createClient()

  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  })

  if (error) {
    return {
      error: formatAuthError(error.message),
    }
  }

  return {
    success: true,
    message:
      "Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña. Revisá tu bandeja de entrada o spam.",
  }
}

export async function resetPasswordAction(formData: FormData) {
  const rawData = {
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  }

  const parsed = resetPasswordSchema.safeParse(rawData)
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Datos inválidos",
    }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return {
      error: "El enlace de recuperación expiró o es inválido. Solicitá uno nuevo.",
    }
  }

  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  })

  if (error) {
    return {
      error: formatAuthError(error.message),
    }
  }

  revalidatePath("/", "layout")

  return {
    success: true,
    message: "Tu contraseña se actualizó correctamente. Ya podés iniciar sesión.",
  }
}
