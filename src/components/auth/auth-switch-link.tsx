"use client"

import React, { Suspense } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"

interface AuthSwitchLinkProps {
  href: string
  className?: string
  children: React.ReactNode
}

function AuthSwitchLinkWithParams({ href, className, children }: AuthSwitchLinkProps) {
  const searchParams = useSearchParams()
  const params = new URLSearchParams()
  const next = searchParams.get("next")
  const email = searchParams.get("email")

  if (next) params.set("next", next)
  if (email) params.set("email", email)

  const query = params.toString()
  const targetHref = query ? `${href}?${query}` : href

  return (
    <Link href={targetHref} className={className}>
      {children}
    </Link>
  )
}

export function AuthSwitchLink(props: AuthSwitchLinkProps) {
  return (
    <Suspense
      fallback={
        <Link href={props.href} className={props.className}>
          {props.children}
        </Link>
      }
    >
      <AuthSwitchLinkWithParams {...props} />
    </Suspense>
  )
}
