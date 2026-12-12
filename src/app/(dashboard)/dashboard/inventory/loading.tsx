import React from "react"

export default function InventoryLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading inventory">
      {/* Title */}
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-xl bg-neutral-200/80" />
        <div className="h-3.5 w-96 max-w-full rounded-lg bg-neutral-200/60" />
      </div>

      {/* Inventory KPI summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="p-4 sm:p-5 rounded-2xl bg-white border border-neutral-200/80 space-y-2.5"
          >
            <div className="h-3.5 w-24 rounded-md bg-neutral-200/70" />
            <div className="h-7 w-28 rounded-lg bg-neutral-200/80" />
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="h-10 w-full sm:flex-1 rounded-xl bg-neutral-100" />
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="h-10 w-28 rounded-xl bg-neutral-100" />
          <div className="h-10 w-36 rounded-xl bg-neutral-200/80" />
        </div>
      </div>

      {/* Table rows */}
      <div className="rounded-2xl bg-white border border-neutral-200/80 overflow-hidden divide-y divide-neutral-100">
        <div className="h-11 bg-neutral-50 px-4 flex items-center justify-between">
          <div className="h-3 w-32 rounded bg-neutral-200/70" />
          <div className="h-3 w-48 rounded bg-neutral-200/70 hidden sm:block" />
          <div className="h-3 w-24 rounded bg-neutral-200/70" />
        </div>
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-neutral-100 shrink-0" />
              <div className="space-y-1.5">
                <div className="h-3.5 w-40 sm:w-56 rounded bg-neutral-200/80" />
                <div className="h-2.5 w-24 rounded bg-neutral-100" />
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="h-5 w-16 rounded-md bg-neutral-100 hidden sm:block" />
              <div className="h-5 w-20 rounded-md bg-neutral-200/80" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
