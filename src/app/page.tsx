import { redirect } from "next/navigation"
import { connection } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { PuntoExpressLanding } from "@/components/landing/punto-express-landing"

export const instant = false

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await connection()

  const params = await searchParams
  const authError = firstParam(params.error) || firstParam(params.error_code)
  if (authError) {
    redirect("/forgot-password?error=expired")
  }

  // Forward auth codes/tokens if Supabase fell back to the root Site URL
  const code = firstParam(params.code)
  const tokenHash = firstParam(params.token_hash)
  const type = firstParam(params.type)

  if (code) {
    const next = firstParam(params.next)
    const query = new URLSearchParams({ code })
    if (next) query.set("next", next)
    redirect(`/auth/callback?${query.toString()}`)
  }

  if (tokenHash && type) {
    const next = firstParam(params.next)
    const query = new URLSearchParams({ token_hash: tokenHash, type })
    if (next) query.set("next", next)
    redirect(`/auth/callback?${query.toString()}`)
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (user) {
    const { count } = await supabase
      .from("business_members")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)

    if (count && count > 0) {
      redirect("/dashboard")
    }
  }

  return <PuntoExpressLanding />
}
