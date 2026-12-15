"use client"

import React, { useState, useTransition } from "react"
import dynamic from "next/dynamic"
import {
  DollarSign,
  TrendingUp,
  ShoppingBag,
  Download,
  Package,
  RefreshCw,
  Trophy,
} from "lucide-react"
import { fetchFinancialReportAction } from "./actions"
import { exportSheetsToExcel } from "@/lib/utils/excel-export"

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Efectivo",
  transfer: "Transferencia / QR",
  debit_card: "Tarjeta Débito",
  credit_card: "Tarjeta Crédito",
  credit: "Fiado / Cta. Cte.",
}

const ReportsCharts = dynamic(
  () => import("./reports-charts").then((m) => m.ReportsCharts),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-2xl bg-white border border-neutral-200 p-5 shadow-sm space-y-4">
            <div className="h-4 w-56 rounded bg-neutral-200" />
            <div className="h-64 w-full rounded-xl bg-neutral-100" />
          </div>
          <div className="rounded-2xl bg-white border border-neutral-200 p-5 shadow-sm space-y-4">
            <div className="h-4 w-36 rounded bg-neutral-200" />
            <div className="h-52 w-full rounded-xl bg-neutral-100" />
            <div className="space-y-2 pt-2 border-t border-neutral-200/80">
              <div className="h-3 w-full rounded bg-neutral-100" />
              <div className="h-3 w-3/4 rounded bg-neutral-100" />
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-neutral-200 p-5 shadow-sm space-y-4">
          <div className="h-4 w-64 rounded bg-neutral-200" />
          <div className="h-56 w-full rounded-xl bg-neutral-100" />
        </div>
      </div>
    ),
  }
)

export interface FinancialReportData {
  gross_revenue: number
  cogs: number
  gross_profit: number
  margin_pct: number
  sales_count: number
  aov: number
  daily_trend: {
    sale_date: string
    revenue: number
    count: number
  }[]
  hourly_distribution: {
    hour_of_day: number
    sales_count: number
    revenue: number
  }[]
  payment_methods: {
    payment_method: string
    count: number
    total: number
  }[]
  top_products: {
    product_name: string
    units_sold: number
    revenue: number
    cost: number
    profit: number
  }[]
}

interface ReportsViewProps {
  initialReport: FinancialReportData
  businessId: string
  currency: string
}

type PeriodPreset = "today" | "7days" | "30days" | "this_month"

export function ReportsView({
  initialReport,
  businessId,
  currency,
}: ReportsViewProps) {
  const [report, setReport] = useState<FinancialReportData>(initialReport)
  const [activePeriod, setActivePeriod] = useState<PeriodPreset>("30days")
  const [productSortBy, setProductSortBy] = useState<"profit" | "units">("profit")
  const [exportError, setExportError] = useState<string | null>(null)
  const [isExporting, setIsExporting] = useState(false)
  const [isPending, startTransition] = useTransition()

  const formatMoney = (amount: number) => {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: currency || "ARS",
      maximumFractionDigits: 2,
    }).format(amount)
  }

  // Calculate Dates for Selected Preset
  const handlePeriodChange = (preset: PeriodPreset) => {
    setActivePeriod(preset)
    const now = new Date()
    let startDate: Date
    const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)

    switch (preset) {
      case "today":
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0)
        break
      case "7days":
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        startDate.setHours(0, 0, 0, 0)
        break
      case "30days":
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
        startDate.setHours(0, 0, 0, 0)
        break
      case "this_month":
        startDate = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0)
        break
    }

    startTransition(async () => {
      const res = await fetchFinancialReportAction(
        businessId,
        startDate.toISOString(),
        endDate.toISOString()
      )
      if (res.success && res.data) {
        setReport(res.data as FinancialReportData)
      }
    })
  }

  // Excel Multi-Tab Export
  const handleExportExcel = async () => {
    if (isExporting) return
    setExportError(null)
    setIsExporting(true)
    try {
      // Sheet 1: Executive Summary
      const summaryData = [
        { Métrica: "Facturación Bruta (Ventas)", Valor: Number(report.gross_revenue ?? 0) },
        { Métrica: "Costo de Mercadería (COGS)", Valor: Number(report.cogs ?? 0) },
        { Métrica: "Ganancia Bruta", Valor: Number(report.gross_profit ?? 0) },
        { Métrica: "Margen Bruto (%)", Valor: `${Number(report.margin_pct ?? 0)}%` },
        { Métrica: "Cantidad Total de Ventas", Valor: Number(report.sales_count ?? 0) },
        { Métrica: "Ticket Promedio (AOV)", Valor: Number(report.aov ?? 0) },
      ]

      // Sheet 2: Top Products
      const productsData = (report.top_products || []).map((p, idx) => ({
        Ranking: idx + 1,
        Producto: p.product_name,
        "Unidades Vendidas": Number(p.units_sold ?? 0),
        Facturacion: Number(p.revenue ?? 0),
        "Costo Total": Number(p.cost ?? 0),
        "Ganancia Neta": Number(p.profit ?? 0),
        Margen: p.revenue > 0 ? `${Math.round((p.profit / p.revenue) * 100)}%` : "0%",
      }))

      // Sheet 3: Payment Methods
      const paymentData = (report.payment_methods || []).map((pm) => ({
        "Metodo de Pago":
          PAYMENT_METHOD_LABELS[pm.payment_method] || pm.payment_method,
        "Cantidad Operaciones": Number(pm.count ?? 0),
        "Total Facturado": Number(pm.total ?? 0),
      }))

      await exportSheetsToExcel(
        [
          {
            name: "Resumen Ejecutivo",
            rows: summaryData,
            headers: ["Métrica", "Valor"],
          },
          {
            name: "Top Productos",
            rows: productsData,
            headers: [
              "Ranking",
              "Producto",
              "Unidades Vendidas",
              "Facturacion",
              "Costo Total",
              "Ganancia Neta",
              "Margen",
            ],
          },
          {
            name: "Metodos de Pago",
            rows: paymentData,
            headers: [
              "Metodo de Pago",
              "Cantidad Operaciones",
              "Total Facturado",
            ],
          },
        ],
        `reporte_financiero_${activePeriod}.xlsx`
      )
    } catch {
      setExportError("No se pudo exportar el reporte a Excel. Intentá nuevamente.")
    } finally {
      setIsExporting(false)
    }
  }

  // Sorted Top Products
  const sortedTopProducts = [...(report.top_products || [])].sort((a, b) => {
    if (productSortBy === "profit") {
      return b.profit - a.profit
    }
    return b.units_sold - a.units_sold
  })

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-[#1E293B]">
            Reportes Financieros y Rentabilidad
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Analítica de facturación, costo de mercadería, margen comercial y horas pico de venta
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Period Selector Tabs */}
          <div className="inline-flex p-1 rounded-xl bg-white border border-neutral-200">
            {(
              [
                { id: "today", label: "Hoy" },
                { id: "7days", label: "7 Días" },
                { id: "30days", label: "30 Días" },
                { id: "this_month", label: "Mes Actual" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => handlePeriodChange(p.id)}
                disabled={isPending}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activePeriod === p.id
                    ? "bg-[#1663A8] text-white shadow-sm"
                    : "text-neutral-400 hover:text-[#1E293B]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Export to Excel */}
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting}
            className="px-3.5 py-2 rounded-xl bg-white border border-neutral-200 hover:border-neutral-300 disabled:opacity-50 text-xs font-semibold text-neutral-800 hover:text-[#1E293B] transition-all flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-amber-500" />
            <span>{isExporting ? "Exportando..." : "Exportar Excel"}</span>
          </button>
        </div>
      </div>

      {/* Loading state indicator */}
      {isPending && (
        <div className="p-3 rounded-xl bg-white/60 border border-neutral-200 text-xs text-[#1663A8] flex items-center gap-2 animate-pulse">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>Actualizando métricas financieras...</span>
        </div>
      )}

      {/* Export error banner */}
      {exportError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700 flex items-center justify-between">
          <span>{exportError}</span>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="text-red-500 hover:text-red-700 font-bold ml-3 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* 5 Headline Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Card 1: Facturación Total */}
        <div className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-sm">
          <div className="flex items-center justify-between text-neutral-400 text-xs mb-1">
            <span className="font-medium uppercase tracking-wider">Facturación</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <h3 className="text-xl font-bold font-mono text-[#1E293B] mt-1">
            {formatMoney(report.gross_revenue)}
          </h3>
          <p className="text-[11px] text-neutral-500 mt-1">Ingresos brutos por ventas</p>
        </div>

        {/* Card 2: Costo de Mercadería (COGS) */}
        <div className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-sm">
          <div className="flex items-center justify-between text-neutral-400 text-xs mb-1">
            <span className="font-medium uppercase tracking-wider">Costo (COGS)</span>
            <Package className="w-4 h-4 text-neutral-500" />
          </div>
          <h3 className="text-xl font-bold font-mono text-neutral-700 mt-1">
            {formatMoney(report.cogs)}
          </h3>
          <p className="text-[11px] text-neutral-500 mt-1">Costo de reposición</p>
        </div>

        {/* Card 3: Ganancia Bruta & Margen % */}
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 shadow-sm">
          <div className="flex items-center justify-between text-emerald-400 text-xs mb-1">
            <span className="font-bold uppercase tracking-wider">Ganancia Bruta</span>
            <span className="font-bold font-mono text-xs bg-emerald-500/20 px-1.5 py-0.5 rounded">
              {report.margin_pct}%
            </span>
          </div>
          <h3 className="text-xl font-black font-mono text-emerald-400 mt-1">
            {formatMoney(report.gross_profit)}
          </h3>
          <p className="text-[11px] text-emerald-500/80 mt-1">Ventas menos costos</p>
        </div>

        {/* Card 4: Ticket Promedio (AOV) */}
        <div className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-sm">
          <div className="flex items-center justify-between text-neutral-400 text-xs mb-1">
            <span className="font-medium uppercase tracking-wider">Ticket Promedio</span>
            <ShoppingBag className="w-4 h-4 text-[#1663A8]" />
          </div>
          <h3 className="text-xl font-bold font-mono text-amber-300 mt-1">
            {formatMoney(report.aov)}
          </h3>
          <p className="text-[11px] text-neutral-500 mt-1">Gasto medio por cliente</p>
        </div>

        {/* Card 5: Cantidad de Ventas */}
        <div className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-sm">
          <div className="flex items-center justify-between text-neutral-400 text-xs mb-1">
            <span className="font-medium uppercase tracking-wider">Operaciones</span>
            <TrendingUp className="w-4 h-4 text-blue-400" />
          </div>
          <h3 className="text-xl font-bold font-mono text-[#1E293B] mt-1">
            {report.sales_count}
          </h3>
          <p className="text-[11px] text-neutral-500 mt-1">Tickets emitidos</p>
        </div>
      </div>

      {/* Visual Analytics Charts (code-split) */}
      <ReportsCharts report={report} currency={currency} />

      {/* Section 4: Top 10 Best-Selling Products Table */}
      <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#1663A8]" />
            <h3 className="font-bold text-[#1E293B] text-base">
              Top 10 Productos Más Rentables y Vendidos
            </h3>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-neutral-50 border border-neutral-200">
            <button
              onClick={() => setProductSortBy("profit")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                productSortBy === "profit"
                  ? "bg-emerald-500 text-neutral-950 shadow-sm"
                  : "text-neutral-400 hover:text-[#1E293B]"
              }`}
            >
              Mayor Ganancia ($)
            </button>
            <button
              onClick={() => setProductSortBy("units")}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                productSortBy === "units"
                  ? "bg-[#1663A8] text-white shadow-sm"
                  : "text-neutral-400 hover:text-[#1E293B]"
              }`}
            >
              Más Vendidos (Unidades)
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/60 text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
                <th className="py-3 px-4 w-12 text-center">#</th>
                <th className="py-3 px-4">Producto</th>
                <th className="py-3 px-4 text-center">Unidades</th>
                <th className="py-3 px-4 text-right">Facturación</th>
                <th className="py-3 px-4 text-right">Costo Total</th>
                <th className="py-3 px-4 text-right">Ganancia Neta</th>
                <th className="py-3 px-4 text-right">Margen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/60">
              {sortedTopProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-neutral-500">
                    <Package className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="font-medium text-neutral-400">Sin datos de productos</p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Los artículos vendidos en este período aparecerán ranqueados acá.
                    </p>
                  </td>
                </tr>
              ) : (
                sortedTopProducts.map((prod, idx) => {
                  const margin =
                    prod.revenue > 0
                      ? Math.round((prod.profit / prod.revenue) * 100)
                      : 0

                  return (
                    <tr
                      key={idx}
                      className="hover:bg-neutral-100/40 transition-colors"
                    >
                      <td className="py-3 px-4 text-center font-bold text-xs font-mono text-amber-500">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#1E293B]">
                        {prod.product_name}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-neutral-700">
                        {prod.units_sold}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-neutral-700">
                        {formatMoney(prod.revenue)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-neutral-500">
                        {formatMoney(prod.cost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-400">
                        {formatMoney(prod.profit)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${
                            margin >= 40
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                              : margin >= 20
                              ? "bg-[#1663A8]/10 text-[#1663A8] border border-[#1663A8]/30"
                              : "bg-neutral-100 text-neutral-600"
                          }`}
                        >
                          {margin}%
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
