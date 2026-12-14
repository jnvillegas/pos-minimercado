"use client"

import React from "react"
import { Banknote, Coins } from "lucide-react"

export const ARS_DENOMINATIONS = [20000, 10000, 2000, 1000, 500, 200, 100] as const

export type BillCounts = Record<number, string>

export function calculateBillCounterTotal(
  counts: BillCounts,
  coinsAmount: string
): number {
  let total = 0

  for (const denomination of ARS_DENOMINATIONS) {
    const raw = counts[denomination]
    if (!raw) continue
    const quantity = parseInt(raw, 10)
    if (!Number.isNaN(quantity) && quantity > 0) {
      total += denomination * quantity
    }
  }

  const parsedCoins = parseFloat(coinsAmount)
  if (Number.isFinite(parsedCoins) && parsedCoins > 0) {
    total += parsedCoins
  }

  return Math.round(total * 100) / 100
}

export function formatBillBreakdownSummary(
  counts: BillCounts,
  coinsAmount: string
): string {
  const billParts: string[] = []

  for (const denomination of ARS_DENOMINATIONS) {
    const raw = counts[denomination]
    if (!raw) continue
    const quantity = parseInt(raw, 10)
    if (!Number.isNaN(quantity) && quantity > 0) {
      billParts.push(`${quantity}x$${denomination.toLocaleString("es-AR")}`)
    }
  }

  const parsedCoins = parseFloat(coinsAmount)
  const roundedCoins = Number.isFinite(parsedCoins) ? Math.round(parsedCoins * 100) / 100 : 0
  const hasCoins = roundedCoins > 0

  if (billParts.length === 0 && !hasCoins) {
    return ""
  }

  if (billParts.length > 0 && hasCoins) {
    return `[Billetes: ${billParts.join(", ")}, Monedas: $${roundedCoins.toLocaleString("es-AR")}]`
  }

  if (billParts.length > 0) {
    return `[Billetes: ${billParts.join(", ")}]`
  }

  return `[Monedas: $${roundedCoins.toLocaleString("es-AR")}]`
}

export interface BillCounterProps {
  counts: BillCounts
  onChangeCount: (denomination: number, value: string) => void
  coinsAmount: string
  onChangeCoins: (value: string) => void
  total: number
  formatMoney: (amount: number) => string
}

export function BillCounter({
  counts,
  onChangeCount,
  coinsAmount,
  onChangeCoins,
  total,
  formatMoney,
}: BillCounterProps) {
  const parsedCoins = parseFloat(coinsAmount)
  const coinsSubtotal =
    !Number.isNaN(parsedCoins) && parsedCoins > 0 ? parsedCoins : 0

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {ARS_DENOMINATIONS.map((denomination) => {
          const rawValue = counts[denomination] ?? ""
          const quantity = parseInt(rawValue, 10)
          const subtotal =
            !Number.isNaN(quantity) && quantity > 0
              ? denomination * quantity
              : 0

          return (
            <div
              key={denomination}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200"
            >
              <div className="flex items-center gap-1.5 min-w-[78px]">
                <Banknote className="w-3.5 h-3.5 text-neutral-400 flex-shrink-0" />
                <span className="text-xs font-mono font-bold text-[#1F1F1F]">
                  ${denomination.toLocaleString("es-AR")}
                </span>
              </div>

              <input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={rawValue}
                onChange={(e) => onChangeCount(denomination, e.target.value)}
                placeholder="0"
                aria-label={`Cantidad de billetes de $${denomination.toLocaleString("es-AR")}`}
                className="w-16 px-2 py-1 rounded-lg bg-white border border-neutral-200 text-center text-sm font-mono font-bold text-[#1F1F1F] placeholder-neutral-400 focus:outline-none focus:border-[#FE9820]"
              />

              <span className="text-xs font-mono text-neutral-500 text-right min-w-[74px] truncate">
                {formatMoney(subtotal)}
              </span>
            </div>
          )
        })}

        {/* Coins / Other loose change */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200">
          <div className="flex items-center gap-1.5 min-w-[78px]">
            <Coins className="w-3.5 h-3.5 text-neutral-400 flex-shrink-0" />
            <span className="text-xs font-semibold text-[#1F1F1F] leading-tight">
              Monedas / Otros ($)
            </span>
          </div>

          <input
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={coinsAmount}
            onChange={(e) => onChangeCoins(e.target.value)}
            placeholder="0"
            aria-label="Monedas y otros en pesos"
            className="w-20 px-2 py-1 rounded-lg bg-white border border-neutral-200 text-right text-sm font-mono font-bold text-[#1F1F1F] placeholder-neutral-400 focus:outline-none focus:border-[#FE9820]"
          />

          <span className="text-xs font-mono text-neutral-500 text-right min-w-[60px] truncate">
            {formatMoney(coinsSubtotal)}
          </span>
        </div>
      </div>

      {/* Total Summary Bar */}
      <div className="px-4 py-3 rounded-xl bg-[#FE9820]/10 border border-[#FE9820]/30 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-[#1F1F1F]">
          Total Efectivo Contado
        </span>
        <span className="text-lg font-black font-mono text-[#1F1F1F]">
          {formatMoney(total)}
        </span>
      </div>
    </div>
  )
}
