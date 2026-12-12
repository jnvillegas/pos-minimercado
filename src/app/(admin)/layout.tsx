import React from "react"
import { connection } from "next/server"
import {
  requirePlatformAdmin,
  getPlatformMetrics,
} from "@/lib/auth/platform-admin"
import { AdminShell } from "@/components/admin/admin-shell"

export const instant = false

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await connection()
  const { user } = await requirePlatformAdmin()
  const metrics = await getPlatformMetrics()

  return (
    <AdminShell
      userEmail={user.email || ""}
      totalBusinesses={metrics.total_businesses || 0}
    >
      {children}
    </AdminShell>
  )
}
