"use client"

import React, { useState } from "react"
import Link from "next/link"

/**
 * Legacy decorative star kept exported for backward compatibility.
 */
export function BrandStar({ className = "w-4 h-4 text-white" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <path d="M12 2C12 7.52285 7.52285 12 2 12C7.52285 12 12 16.4772 12 22C12 16.4772 16.4772 12 22 12C16.4772 12 12 7.52285 12 2Z" />
    </svg>
  )
}

export function BrandIcon({
  className = "",
  size = 40,
  variant = "default",
}: {
  className?: string
  size?: number
  variant?: "default" | "on-dark"
}) {
  const [replayKey, setReplayKey] = useState(0)

  const handleReplay = () => {
    setReplayKey((prev) => prev + 1)
  }

  const isOnDark = variant === "on-dark"

  const containerClasses = isOnDark
    ? "bg-white/15 border border-white/25 backdrop-blur-xs"
    : "bg-white/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/60 shadow-xs"

  const speedColors = isOnDark
    ? ["#BAE6FD", "#E0F2FE", "#BAE6FD"]
    : ["#3892D6", "#5AB4F5", "#3892D6"]

  const dotColor = isOnDark ? "#FFFFFF" : "#0C3359"

  const arcColors = isOnDark
    ? ["#FFFFFF", "#E0F2FE", "#BAE6FD"]
    : ["#1663A8", "#3892D6", "#5AB4F5"]

  return (
    <div
      style={{ width: size, height: size }}
      onClick={handleReplay}
      onDoubleClick={handleReplay}
      title="Punto Express"
      className={`relative rounded-xl p-1 flex items-center justify-center shrink-0 overflow-hidden cursor-pointer select-none ${containerClasses} ${className}`}
    >
      <svg
        key={replayKey}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Punto Express"
        className="w-full h-full"
      >
        {/* Left speed bars */}
        <line
          x1="8"
          y1="17"
          x2="15"
          y2="17"
          stroke={speedColors[0]}
          strokeWidth="3.2"
          strokeLinecap="round"
          className="pe-logo-speed-1"
        />
        <line
          x1="5"
          y1="24"
          x2="15"
          y2="24"
          stroke={speedColors[1]}
          strokeWidth="3.2"
          strokeLinecap="round"
          className="pe-logo-speed-2"
        />
        <line
          x1="10"
          y1="31"
          x2="15"
          y2="31"
          stroke={speedColors[2]}
          strokeWidth="3.2"
          strokeLinecap="round"
          className="pe-logo-speed-3"
        />

        {/* Central dot */}
        <circle
          cx="21.5"
          cy="24"
          r="4.2"
          fill={dotColor}
          className="pe-logo-dot"
        />

        {/* Contactless signal arcs */}
        <path
          d="M 27.86 17.64 A 9 9 0 0 1 27.86 30.36"
          stroke={arcColors[0]}
          strokeWidth="3.2"
          strokeLinecap="round"
          className="pe-logo-arc-1"
        />
        <path
          d="M 31.75 13.75 A 14.5 14.5 0 0 1 31.75 34.25"
          stroke={arcColors[1]}
          strokeWidth="3.2"
          strokeLinecap="round"
          className="pe-logo-arc-2"
        />
        <path
          d="M 35.64 9.86 A 20 20 0 0 1 35.64 38.14"
          stroke={arcColors[2]}
          strokeWidth="3.2"
          strokeLinecap="round"
          className="pe-logo-arc-3"
        />
      </svg>
    </div>
  )
}

export function BrandLogo({
  href,
  subtitle,
  size = "md",
  className = "",
}: {
  href?: string
  subtitle?: string
  size?: "sm" | "md" | "lg"
  className?: string
}) {
  const iconSizes = {
    sm: 32,
    md: 40,
    lg: 48,
  }

  const textSizes = {
    sm: "text-lg",
    md: "text-2xl",
    lg: "text-3xl",
  }

  const content = (
    <div className={`flex items-center gap-3 ${className}`}>
      <BrandIcon size={iconSizes[size]} />
      <div className="flex flex-col">
        <div className={`flex items-center gap-1.5 font-bold tracking-tight ${textSizes[size]}`}>
          <span className="text-[#0C3359] dark:text-white">Punto</span>
          <span className="text-[#1663A8] dark:text-[#5AB4F5]">Express</span>
        </div>
        {subtitle && (
          <span className="text-xs text-[#64748B] font-normal">
            {subtitle}
          </span>
        )}
      </div>
    </div>
  )

  if (href) {
    return (
      <Link href={href} className="inline-flex focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1663A8] rounded-xl">
        {content}
      </Link>
    )
  }

  return content
}

export function BrandCard({
  className = "",
}: {
  className?: string
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0C3359] via-[#1663A8] to-[#5AB4F5] p-6 text-white shadow-xl shadow-[#1663A8]/20 flex items-center justify-between ${className}`}
    >
      {/* Decorative organic background curve */}
      <div className="absolute -right-8 -bottom-10 w-44 h-44 rounded-full bg-white/10 blur-xl pointer-events-none" />
      <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-white/15 rounded-l-full pointer-events-none" />

      <div className="relative z-10 flex items-center gap-3">
        <BrandIcon size={44} variant="on-dark" />
        <div>
          <h3 className="text-2xl font-bold tracking-tight text-white drop-shadow-sm">
            Punto Express
          </h3>
          <p className="text-xs text-white/90 font-medium">
            Punto de venta y gestión de stock ágil
          </p>
        </div>
      </div>
    </div>
  )
}
