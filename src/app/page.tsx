import { redirect } from "next/navigation"
import { connection } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { PuntoExpressLanding } from "@/components/landing/punto-express-landing"

export const instant = false

export default async function HomePage() {
  await connection()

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
