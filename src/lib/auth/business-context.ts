import { cache } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"

export interface ActiveBusinessContext {
  user: {
    id: string
    email?: string
    user_metadata?: Record<string, any>
  }
  business: {
    id: string
    name: string
    industry: string
    currency: string
    created_at?: string
  }
  role: string
  isPlatformAdmin: boolean
  isSupportMode: boolean
}

export const getActiveBusinessContext = cache(
  async (): Promise<ActiveBusinessContext> => {
    const [supabase, cookieStore] = await Promise.all([
      createClient(),
      cookies(),
    ])

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      redirect("/login")
    }

    const supportBusinessId = cookieStore.get(
      "support_target_business_id"
    )?.value

    // Run platform admin check, normal tenant membership lookup, and optional support business lookup in parallel
    const [{ data: adminRecord }, membersRes, targetBusinessRes] =
      await Promise.all([
        supabase
          .from("platform_admins")
          .select("role")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("business_members")
          .select(`
            role,
            businesses (
              id,
              name,
              industry,
              currency,
              created_at
            )
          `)
          .eq("user_id", user.id)
          .limit(1),
        supportBusinessId
          ? supabase
              .from("businesses")
              .select("id, name, industry, currency, created_at")
              .eq("id", supportBusinessId)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ])

    const isOwnerEmail =
      user.email === "dueño@minimercado.com" ||
      user.email === "jnvillegas86@gmail.com" ||
      user.email === "jnvillegas85@gmail.com"

    const isPlatformAdmin = Boolean(adminRecord || isOwnerEmail)

    // Support Mode: impersonating a client business as platform admin
    if (supportBusinessId && isPlatformAdmin && targetBusinessRes.data) {
      return {
        user,
        business: targetBusinessRes.data,
        role: "support",
        isPlatformAdmin: true,
        isSupportMode: true,
      }
    }

    // Normal tenant resolution from user's membership
    const { data: members, error } = membersRes

    if (error || !members || members.length === 0 || !members[0].businesses) {
      redirect("/login")
    }

    const membership = members[0]
    const business = Array.isArray(membership.businesses)
      ? membership.businesses[0]
      : membership.businesses

    return {
      user,
      business,
      role: membership.role,
      isPlatformAdmin,
      isSupportMode: false,
    }
  }
)
