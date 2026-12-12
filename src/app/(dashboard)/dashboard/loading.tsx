import React from "react"

export default function DashboardLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading content">
      {/* Header skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-52 rounded-xl bg-neutral-200/80" />
          <div className="h-3.5 w-80 max-w-full rounded-lg bg-neutral-200/60" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-28 rounded-xl bg-neutral-200/70" />
          <div className="h-10 w-36 rounded-xl bg-neutral-200/80" />
        </div>
      </div>

      {/* KPI cards skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="p-5 rounded-2xl bg-white border border-neutral-200/80 shadow-2xs space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-24 rounded-md bg-neutral-200/70" />
              <div className="h-9 w-9 rounded-xl bg-neutral-100" />
            </div>
            <div className="h-7 w-32 rounded-lg bg-neutral-200/80" />
            <div className="h-3 w-20 rounded-md bg-neutral-100" />
          </div>
        ))}
      </div>

      {/* Main content card skeleton */}
      <div className="rounded-3xl bg-white border border-neutral-200/80 shadow-2xs p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-neutral-100">
          <div className="h-10 w-full sm:w-80 rounded-xl bg-neutral-100" />
          <div className="flex items-center gap-2">
            <div className="h-9 w-24 rounded-xl bg-neutral-100" />
            <div className="h-9 w-24 rounded-xl bg-neutral-100" />
          </div>
        </div>

        <div className="space-y-3 pt-1">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between py-3 px-3 rounded-2xl bg-neutral-50/70 border border-neutral-100"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-neutral-200/70 shrink-0" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-40 sm:w-56 rounded-md bg-neutral-200/80" />
                  <div className="h-2.5 w-24 rounded-md bg-neutral-200/60" />
                </div>
              </div>
              <div className="h-5 w-20 rounded-lg bg-neutral-200/70" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
