import React from "react"

export default function AdminLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading admin panel">
      <div className="space-y-2">
        <div className="h-7 w-56 rounded-xl bg-neutral-200/80" />
        <div className="h-3.5 w-80 max-w-full rounded-lg bg-neutral-200/60" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="p-5 rounded-2xl bg-white border border-neutral-200/80 space-y-3"
          >
            <div className="h-3.5 w-24 rounded-md bg-neutral-200/70" />
            <div className="h-7 w-32 rounded-lg bg-neutral-200/80" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-white border border-neutral-200/80 p-5 space-y-3">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-12 w-full rounded-xl bg-neutral-50" />
        ))}
      </div>
    </div>
  )
}
