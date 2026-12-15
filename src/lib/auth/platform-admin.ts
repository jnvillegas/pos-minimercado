import { cache } from "react"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"

export interface CachedPlatformMetrics {
  total_businesses: number
  active_today: number
  total_gmv: number
  total_sales_count: number
  total_products: number
}

const BOOTSTRAP_PLATFORM_ADMIN_EMAILS = new Set([
  "dueño@minimercado.com",
  "jnvillegas86@gmail.com",
  "jnvillegas85@gmail.com",
])

export async function isUserPlatformAdmin(
  supabase: Awaited<ReturnType<typeof createClient>>,
  user: { id: string; email?: string | null }
): Promise<boolean> {
  const { data: adminRecord } = await supabase
    .from("platform_admins")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle()

  if (adminRecord) {
    return true
  }

  const normalizedEmail = user.email?.toLowerCase() || ""
  if (BOOTSTRAP_PLATFORM_ADMIN_EMAILS.has(normalizedEmail)) {
    try {
      await supabase.rpc("is_platform_admin")
    } catch {
      // Ignore background registration error
    }
    return true
  }

  return false
}

export const requirePlatformAdmin = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect("/login")
  }

  // Check platform_admins table
  const { data: adminRecord } = await supabase
    .from("platform_admins")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle()

  // Fallback for initial platform bootstrap
  const isOwnerEmail = BOOTSTRAP_PLATFORM_ADMIN_EMAILS.has(
    user.email?.toLowerCase() || ""
  )

  if (!adminRecord && !isOwnerEmail) {
    redirect("/dashboard")
  }

  // If user is authorized by email but not yet in platform_admins, auto-register via RPC
  if (!adminRecord && isOwnerEmail) {
    try {
      await supabase.rpc("is_platform_admin")
    } catch {
      // Ignore background registration error
    }
  }

  return { user, role: adminRecord?.role || "superadmin" }
})

export const getPlatformMetrics = cache(
  async (): Promise<CachedPlatformMetrics> => {
    const supabase = await createClient()
    const { data } = await supabase.rpc("get_platform_metrics")

    return (
      data || {
        total_businesses: 0,
        active_today: 0,
        total_gmv: 0,
        total_sales_count: 0,
        total_products: 0,
      }
    )
  }
)
