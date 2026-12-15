"use client"

import type * as XLSXTypes from "xlsx"

type XlsxModule = typeof XLSXTypes & {
  default?: typeof XLSXTypes
}

export interface ExcelSheetConfig {
  name: string
  rows: Record<string, unknown>[]
  headers?: string[]
  colWidths?: number[]
}

const EXCEL_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

/**
 * Dynamically loads SheetJS and normalizes ESM/CJS default-export interop
 * across Next.js / Turbopack / Webpack bundles.
 */
export async function loadXlsx(): Promise<typeof XLSXTypes> {
  const mod = (await import("xlsx")) as XlsxModule
  const candidate =
    mod.utils && typeof mod.write === "function" && typeof mod.read === "function"
      ? mod
      : mod.default
  if (
    !candidate ||
    !candidate.utils ||
    typeof candidate.write !== "function" ||
    typeof candidate.read !== "function"
  ) {
    throw new Error("No se pudo inicializar el módulo de Excel.")
  }
  return candidate
}

function sanitizeSheetName(name: string, usedNames: Set<string>): string {
  const cleaned = name
    .replace(/[:\\/?*[\]]/g, " ")
    .trim()
    .replace(/^'+|'+$/g, "")
    .trim()
  const base = (cleaned || "Hoja1").slice(0, 31)

  if (!usedNames.has(base.toLowerCase())) {
    usedNames.add(base.toLowerCase())
    return base
  }

  let counter = 2
  while (true) {
    const suffix = ` (${counter})`
    const candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase())
      return candidate
    }
    counter += 1
  }
}

function computeAutoColumnWidths(
  headers: string[],
  rows: Record<string, unknown>[]
): { wch: number }[] {
  return headers.map((header) => {
    let maxLen = header.length
    for (const row of rows) {
      const value = row[header]
      if (value != null) {
        const len = String(value).length
        if (len > maxLen) maxLen = len
      }
    }
    return { wch: Math.min(48, Math.max(12, maxLen + 3)) }
  })
}

/**
 * Triggers a reliable browser file download via Blob + ObjectURL instead of
 * SheetJS's internal writeFile helper, which can fail silently in PWA/mobile/ESM contexts.
 */
export function triggerExcelDownload(
  buffer: ArrayBuffer | Uint8Array,
  filename: string
): void {
  const safeFilename = filename.toLowerCase().endsWith(".xlsx")
    ? filename
    : `${filename}.xlsx`

  const blobPart: BlobPart =
    buffer instanceof Uint8Array
      ? new Uint8Array(buffer)
      : buffer

  const blob = new Blob([blobPart], { type: EXCEL_MIME_TYPE })
  const url = URL.createObjectURL(blob)

  const link = document.createElement("a")
  link.href = url
  link.download = safeFilename
  link.rel = "noopener"
  link.style.display = "none"

  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)

  // Delay revocation so Safari / mobile browsers finish starting the download
  window.setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1500)
}

/**
 * Builds a multi-sheet .xlsx workbook and downloads it reliably in the browser.
 */
export async function exportSheetsToExcel(
  sheets: ExcelSheetConfig[],
  filename: string
): Promise<void> {
  if (!sheets.length) {
    throw new Error("No hay hojas para exportar.")
  }

  const XLSX = await loadXlsx()
  const workbook = XLSX.utils.book_new()
  const usedSheetNames = new Set<string>()

  for (const sheetConfig of sheets) {
    const headers =
      sheetConfig.headers && sheetConfig.headers.length > 0
        ? sheetConfig.headers
        : sheetConfig.rows.length > 0
          ? Object.keys(sheetConfig.rows[0])
          : []

    const worksheet =
      sheetConfig.rows.length > 0
        ? XLSX.utils.json_to_sheet(
            sheetConfig.rows,
            headers.length > 0 ? { header: headers } : undefined
          )
        : XLSX.utils.aoa_to_sheet(headers.length > 0 ? [headers] : [[]])

    if (sheetConfig.colWidths && sheetConfig.colWidths.length > 0) {
      worksheet["!cols"] = sheetConfig.colWidths.map((wch) => ({ wch }))
    } else if (headers.length > 0) {
      worksheet["!cols"] = computeAutoColumnWidths(headers, sheetConfig.rows)
    }

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      sanitizeSheetName(sheetConfig.name, usedSheetNames)
    )
  }

  const arrayBuffer = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  }) as ArrayBuffer | Uint8Array

  triggerExcelDownload(arrayBuffer, filename)
}

/**
 * Parses an uploaded .xlsx, .xls, or .csv file into JSON rows.
 * Reads UTF-8 .csv files as text so Spanish accents without a BOM are preserved.
 */
export async function readSpreadsheetFile(
  file: File
): Promise<Record<string, unknown>[]> {
  const XLSX = await loadXlsx()
  const isCsv = file.name.toLowerCase().endsWith(".csv")
  const workbook = isCsv
    ? XLSX.read(await file.text(), { type: "string" })
    : XLSX.read(await file.arrayBuffer(), { type: "array" })
  const firstSheetName = workbook.SheetNames[0]
  if (!firstSheetName) {
    return []
  }
  const sheet = workbook.Sheets[firstSheetName]
  if (!sheet) {
    return []
  }
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  })
}
