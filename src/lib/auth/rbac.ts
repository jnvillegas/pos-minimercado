import { cache } from "react"
import { createClient } from "@/lib/supabase/server"
import { redirect } from "next/navigation"

export type AppRole = "owner" | "manager" | "cashier"

export const getUserRole = cache(
  async (
    businessId: string
  ): Promise<{ role: AppRole | null; userId: string | null }> => {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return { role: null, userId: null }

    const isOwnerEmail =
      user.email === "dueño@minimercado.com" ||
      user.email === "jnvillegas86@gmail.com" ||
      user.email === "jnvillegas85@gmail.com"

    if (isOwnerEmail) {
      return { role: "owner", userId: user.id }
    }

    // Platform admins have full owner access in support mode; query alongside business membership in parallel
    const [{ data: adminRecord }, { data: member }] = await Promise.all([
      supabase
        .from("platform_admins")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("business_members")
        .select("role")
        .eq("business_id", businessId)
        .eq("user_id", user.id)
        .maybeSingle(),
    ])

    if (adminRecord) {
      return { role: "owner", userId: user.id }
    }

    return { role: (member?.role as AppRole) || null, userId: user.id }
  }
)

export async function requireOwner(businessId: string) {
  const { role } = await getUserRole(businessId)
  if (role !== "owner") {
    redirect("/dashboard")
  }
}

export async function requireOwnerOrManager(businessId: string) {
  const { role } = await getUserRole(businessId)
  if (role !== "owner" && role !== "manager") {
    redirect("/dashboard")
  }
}
