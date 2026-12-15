"use server"

import { revalidatePath } from "next/cache"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"

export async function acceptInviteAction(token: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: "Debés iniciar sesión para aceptar la invitación" }
  }

  const { data, error } = await supabase.rpc("accept_invitation", {
    p_token: token,
  })

  if (error) {
    return { error: error.message || "Error al aceptar la invitación" }
  }

  if (
    typeof data === "object" &&
    data !== null &&
    "business_id" in data &&
    typeof data.business_id === "string" &&
    data.business_id
  ) {
    const cookieStore = await cookies()
    cookieStore.set("active_business_id", data.business_id, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
    })
  }

  revalidatePath("/", "layout")
  redirect("/dashboard")
}
