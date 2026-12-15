"use client"

import React, { useState } from "react"
import { Download } from "lucide-react"
import { exportSheetsToExcel } from "@/lib/utils/excel-export"

export interface AdminPaymentExportRow {
  id: string
  businessName: string
  ownerEmail: string | null
  plan: string
  amount: number
  date: string
  status: string
  method: string
}

export function ExportPaymentsButton({
  payments,
}: {
  payments: AdminPaymentExportRow[]
}) {
  const [isExporting, setIsExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const handleExport = async () => {
    if (isExporting) return
    setExportError(null)
    setIsExporting(true)
    try {
      const rows = payments.map((pay) => ({
        Comprobante: pay.id,
        Comercio: pay.businessName,
        Email: pay.ownerEmail ?? "",
        Concepto: pay.plan,
        Monto: Number(pay.amount ?? 0),
        Metodo: pay.method,
        Estado: pay.status === "paid" ? "Cobrado" : pay.status,
        Fecha: new Date(pay.date).toLocaleDateString("es-AR"),
      }))

      const todaySlug = new Date().toISOString().slice(0, 10)
      await exportSheetsToExcel(
        [
          {
            name: "Cobros Plataforma",
            rows,
            headers: [
              "Comprobante",
              "Comercio",
              "Email",
              "Concepto",
              "Monto",
              "Metodo",
              "Estado",
              "Fecha",
            ],
          },
        ],
        `cobros_plataforma_${todaySlug}.xlsx`
      )
    } catch {
      setExportError("No se pudo exportar a Excel. Intentá nuevamente.")
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={handleExport}
        disabled={isExporting}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 disabled:opacity-50 text-neutral-700 text-xs font-semibold shadow-xs cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{isExporting ? "Exportando..." : "Exportar Excel"}</span>
      </button>
      {exportError && (
        <span className="text-[11px] font-medium text-red-600">{exportError}</span>
      )}
    </div>
  )
}
