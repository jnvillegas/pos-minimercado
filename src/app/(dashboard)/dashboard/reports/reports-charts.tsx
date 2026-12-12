"use client"

import React from "react"
import { TrendingUp, CreditCard, Clock } from "lucide-react"
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from "recharts"
import type { FinancialReportData } from "./reports-view"

const PIE_COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#8b5cf6", "#ec4899"]

interface ReportsChartsProps {
  report: FinancialReportData
  currency: string
}

export function ReportsCharts({ report, currency }: ReportsChartsProps) {
  const formatMoney = (amount: number) => {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: currency || "ARS",
      maximumFractionDigits: 2,
    }).format(amount)
  }

  const formatPaymentName = (method: string) => {
    switch (method) {
      case "cash":
        return "Efectivo"
      case "transfer":
        return "Transferencia"
      case "debit_card":
        return "Débito"
      case "credit_card":
        return "Crédito"
      default:
        return method
    }
  }

  return (
    <div className="space-y-6">
      {/* Visual Analytics Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Chart 1: Daily Revenue Trend (Area Chart) */}
        <div className="lg:col-span-2 rounded-2xl bg-white border border-neutral-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#FE9820]" />
              <h3 className="font-bold text-[#1F1F1F] text-sm">Evolución de Facturación Diaria</h3>
            </div>
            <span className="text-[11px] text-neutral-500">Monto total facturado por día</span>
          </div>

          <div className="h-64 w-full pt-2">
            {report.daily_trend && report.daily_trend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={report.daily_trend}>
                  <defs>
                    <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="sale_date"
                    stroke="#737373"
                    fontSize={11}
                    tickLine={false}
                  />
                  <YAxis
                    stroke="#737373"
                    fontSize={11}
                    tickLine={false}
                    tickFormatter={(val) => `$${val.toLocaleString("es-AR")}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#171717",
                      borderColor: "#262626",
                      borderRadius: "12px",
                      color: "#fff",
                      fontSize: "12px",
                    }}
                    formatter={(value) => [`$${Number(value || 0).toLocaleString("es-AR")}`, "Venta"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#revenueGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-neutral-500">
                Sin ventas registradas en el período seleccionado.
              </div>
            )}
          </div>
        </div>

        {/* Chart 2: Payment Methods Share (Donut / Pie Chart) */}
        <div className="rounded-2xl bg-white border border-neutral-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-400" />
              <h3 className="font-bold text-[#1F1F1F] text-sm">Métodos de Cobro</h3>
            </div>
          </div>

          <div className="h-52 w-full">
            {report.payment_methods && report.payment_methods.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={report.payment_methods}
                    dataKey="total"
                    nameKey="payment_method"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={4}
                  >
                    {report.payment_methods.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={PIE_COLORS[index % PIE_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#171717",
                      borderColor: "#262626",
                      borderRadius: "12px",
                      color: "#fff",
                      fontSize: "12px",
                    }}
                    formatter={(val) => [`$${Number(val || 0).toLocaleString("es-AR")}`, "Total"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-neutral-500">
                Sin cobros registrados
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="space-y-1.5 pt-2 border-t border-neutral-200/80">
            {(report.payment_methods || []).map((pm, idx) => (
              <div
                key={pm.payment_method}
                className="flex items-center justify-between text-xs text-neutral-700"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  <span>{formatPaymentName(pm.payment_method)}</span>
                </div>
                <span className="font-mono font-semibold">
                  {formatMoney(Number(pm.total))}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Chart 3: Peak Hours Distribution (Bar Chart) */}
      <div className="rounded-2xl bg-white border border-neutral-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-400" />
            <h3 className="font-bold text-[#1F1F1F] text-sm">
              Horarios Pico de Atención (Volumen de Tickets)
            </h3>
          </div>
          <span className="text-[11px] text-neutral-500">
            Identificá las franjas horarias con mayor afluencia de clientes
          </span>
        </div>

        <div className="h-56 w-full pt-2">
          {report.hourly_distribution && report.hourly_distribution.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.hourly_distribution}>
                <XAxis
                  dataKey="hour_of_day"
                  stroke="#737373"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(val) => `${val}:00`}
                />
                <YAxis
                  stroke="#737373"
                  fontSize={11}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#171717",
                    borderColor: "#262626",
                    borderRadius: "12px",
                    color: "#fff",
                    fontSize: "12px",
                  }}
                  formatter={(val) => [`${val || 0} operaciones`, "Tickets"]}
                  labelFormatter={(lbl) => `Horario: ${lbl}:00 hs`}
                />
                <Bar
                  dataKey="sales_count"
                  fill="#3b82f6"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-neutral-500">
              Sin datos de franja horaria en este período.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
