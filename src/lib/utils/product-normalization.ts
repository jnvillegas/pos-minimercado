const ACCENTED_VOWEL_MAP: Record<string, string> = {
  á: "a",
  à: "a",
  â: "a",
  ä: "a",
  ã: "a",
  é: "e",
  è: "e",
  ê: "e",
  ë: "e",
  í: "i",
  ì: "i",
  î: "i",
  ï: "i",
  ó: "o",
  ò: "o",
  ô: "o",
  ö: "o",
  õ: "o",
  ú: "u",
  ù: "u",
  û: "u",
  ü: "u",
}

/**
 * Trims leading/trailing whitespace and collapses internal whitespace sequences
 * into a single space for consistent display and storage.
 */
export function normalizeProductNameForDisplay(value: string): string {
  return value.trim().replace(/\s+/g, " ")
}

/**
 * Produces a canonical comparison key for product names:
 * trims/collapses spaces, normalizes to NFC, lowercases, and folds accented vowels
 * while preserving "ñ" and numeric/size tokens (e.g. 500ml vs 1.5L).
 */
export function normalizeProductNameKey(value: string): string {
  return normalizeProductNameForDisplay(value)
    .normalize("NFC")
    .toLowerCase()
    .replace(
      /[áàâäãéèêëíìîïóòôöõúùûü]/g,
      (char) => ACCENTED_VOWEL_MAP[char] ?? char
    )
}

/**
 * Returns a trimmed non-empty barcode string for storage, or null if empty.
 */
export function normalizeBarcodeForStorage(
  value: string | null | undefined
): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

/**
 * Produces a canonical comparison key for barcodes:
 * trims, lowercases, removes whitespace/hyphens/underscores/dots, and strips
 * leading zeroes when the cleaned value is purely numeric (falling back to "0").
 */
export function normalizeBarcodeKey(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[\s\-_.]+/g, "")

  if (!cleaned) return ""

  if (/^\d+$/.test(cleaned)) {
    return cleaned.replace(/^0+/, "") || "0"
  }

  return cleaned
}

/**
 * Returns true when both barcodes normalize to the same non-empty canonical key.
 */
export function barcodesMatch(a: string, b: string): boolean {
  const keyA = normalizeBarcodeKey(a)
  const keyB = normalizeBarcodeKey(b)
  return keyA !== "" && keyA === keyB
}
