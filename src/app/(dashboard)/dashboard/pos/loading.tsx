import React from "react"

export default function PosLoading() {
  return (
    <div
      className="flex flex-col lg:flex-row gap-6 min-h-[calc(100vh-8rem)] animate-pulse"
      aria-busy="true"
      aria-label="Loading point of sale"
    >
      {/* Left column: scanner bar, search/categories, and product grid */}
      <div className="flex-1 flex flex-col space-y-4 min-w-0">
        <div className="flex items-center gap-2">
          <div className="h-12 flex-1 rounded-xl bg-white border border-neutral-200" />
          <div className="h-12 w-24 rounded-xl bg-neutral-200/80 shrink-0" />
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="h-10 flex-1 rounded-xl bg-white border border-neutral-200" />
          <div className="flex items-center gap-1.5 overflow-hidden">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-9 w-20 rounded-xl bg-white border border-neutral-200 shrink-0"
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="p-4 rounded-2xl bg-white border border-neutral-200/80 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="h-4 w-28 rounded-md bg-neutral-200/80" />
                <div className="h-5 w-12 rounded-full bg-neutral-100" />
              </div>
              <div className="h-3 w-20 rounded-md bg-neutral-100" />
              <div className="pt-2 flex items-center justify-between">
                <div className="h-6 w-20 rounded-lg bg-neutral-200/80" />
                <div className="h-8 w-8 rounded-xl bg-neutral-100" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right column: cart & checkout summary */}
      <div className="w-full lg:w-96 shrink-0 rounded-3xl bg-white border border-neutral-200/80 p-5 flex flex-col justify-between space-y-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
            <div className="h-5 w-32 rounded-lg bg-neutral-200/80" />
            <div className="h-6 w-16 rounded-full bg-neutral-100" />
          </div>
          <div className="py-12 flex flex-col items-center justify-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-neutral-100" />
            <div className="h-3.5 w-36 rounded-md bg-neutral-200/70" />
            <div className="h-3 w-48 rounded-md bg-neutral-100" />
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-neutral-100">
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-20 rounded-md bg-neutral-200/70" />
            <div className="h-4 w-16 rounded-md bg-neutral-200/70" />
          </div>
          <div className="flex items-center justify-between">
            <div className="h-5 w-16 rounded-md bg-neutral-200/80" />
            <div className="h-7 w-28 rounded-lg bg-neutral-200/80" />
          </div>
          <div className="h-12 w-full rounded-2xl bg-neutral-200/80" />
        </div>
      </div>
    </div>
  )
}
