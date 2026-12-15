"use client"

import React, { useActionState } from "react"
import { Loader2, UserCheck } from "lucide-react"
import { acceptInviteAction } from "./actions"

interface AcceptInviteFormProps {
  token: string
}

export function AcceptInviteForm({ token }: AcceptInviteFormProps) {
  const [state, formAction, isPending] = useActionState(
    async (_prevState: { error?: string } | null) => {
      return await acceptInviteAction(token)
    },
    null
  )

  return (
    <form action={formAction} className="space-y-3">
      {state?.error && (
        <div
          role="alert"
          className="p-3 text-xs font-medium rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-left"
        >
          {state.error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 disabled:opacity-60 disabled:cursor-not-allowed text-neutral-950 font-bold text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
      >
        {isPending ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Aceptando invitación...</span>
          </>
        ) : (
          <>
            <UserCheck className="w-4 h-4 stroke-[3]" />
            <span>Aceptar Invitación y Entrar</span>
          </>
        )}
      </button>
    </form>
  )
}
