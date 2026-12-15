"use client"

import React, { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Input } from "@/components/ui/input"

type PrefilledEmailInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "type" | "value" | "defaultValue" | "onChange"
>

function EmailInputWithSearchParams(props: PrefilledEmailInputProps) {
  const searchParams = useSearchParams()
  const queryEmail = searchParams.get("email") || ""
  const [value, setValue] = useState(queryEmail)

  useEffect(() => {
    if (queryEmail) {
      setValue((current) => (current === "" ? queryEmail : current))
    }
  }, [queryEmail])

  return (
    <Input
      {...props}
      type="email"
      value={value}
      onChange={(e) => setValue(e.target.value)}
    />
  )
}

export function PrefilledEmailInput(props: PrefilledEmailInputProps) {
  return (
    <Suspense fallback={<Input {...props} type="email" />}>
      <EmailInputWithSearchParams {...props} />
    </Suspense>
  )
}
