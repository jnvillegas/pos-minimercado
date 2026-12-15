import { NextResponse } from "next/server"
import type { EmailOtpType } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"

function getSafeNextPath(
  rawNext: string | null,
  origin: string,
  fallbackPath: string
): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//") || rawNext.includes("\\")) {
    return fallbackPath
  }
  try {
    const parsed = new URL(rawNext, origin)
    if (parsed.origin !== origin) {
      return fallbackPath
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallbackPath
  }
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const { searchParams } = requestUrl

  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "")
  const origin = configuredOrigin || requestUrl.origin

  if (searchParams.get("error") || searchParams.get("error_code")) {
    return NextResponse.redirect(`${origin}/forgot-password?error=expired`)
  }

  const code = searchParams.get("code")
  const tokenHash = searchParams.get("token_hash")
  const type = searchParams.get("type")

  // Default to /reset-password when callback is hit without explicit ?next (e.g. clean redirectTo)
  const fallbackPath =
    type === "signup" || type === "email" ? "/dashboard" : "/reset-password"
  const safeNext = getSafeNextPath(searchParams.get("next"), origin, fallbackPath)

  const supabase = await createClient()

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`)
    }
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    })
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`)
    }
  }

  return NextResponse.redirect(`${origin}/forgot-password?error=expired`)
}
