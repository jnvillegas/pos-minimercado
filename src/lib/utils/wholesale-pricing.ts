export interface WholesalePriceableProduct {
  sale_price: number
  wholesale_price?: number | null
  wholesale_min_qty?: number | null
}

export interface EffectiveUnitPriceResult {
  unitPrice: number
  isWholesaleApplied: boolean
}

function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  if (typeof value === "string" && value.trim() === "") return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

export function resolveEffectiveUnitPrice(
  product: WholesalePriceableProduct,
  quantity: number,
  isWholesaleMode: boolean
): EffectiveUnitPriceResult {
  const retailPrice = Number(product.sale_price)
  const wholesalePrice = toFiniteNumber(product.wholesale_price)
  const minQty = toFiniteNumber(product.wholesale_min_qty)

  if (wholesalePrice != null && wholesalePrice >= 0) {
    const qualifiesByThreshold =
      minQty != null && minQty > 0 && quantity >= minQty

    if (isWholesaleMode || qualifiesByThreshold) {
      return {
        unitPrice: wholesalePrice,
        isWholesaleApplied: true,
      }
    }
  }

  return {
    unitPrice: retailPrice,
    isWholesaleApplied: false,
  }
}

export function formatPackLabel(packLabel?: string | null): string {
  const trimmed = typeof packLabel === "string" ? packLabel.trim() : ""
  return trimmed.length > 0 ? trimmed : "Pack"
}
