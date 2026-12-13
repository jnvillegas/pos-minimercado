"use client"

import React, { Suspense } from "react"
import { useSearchParams } from "next/navigation"

function NextRedirectInput() {
  const searchParams = useSearchParams()
  const next = searchParams.get("next") || ""
  if (!next) return null
  return <input type="hidden" name="next" value={next} />
}

export function NextRedirectField() {
  return (
    <Suspense fallback={null}>
      <NextRedirectInput />
    </Suspense>
  )
}
