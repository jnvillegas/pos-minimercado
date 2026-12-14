"use client"

import React, { useState, useTransition } from "react"
import {
  Landmark,
  DollarSign,
  Clock,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  Receipt,
  CreditCard,
  Banknote,
  Lock,
  Unlock,
  RefreshCw,
  X,
  AlertTriangle,
  EyeOff,
  Calculator,
  Hash,
  ArrowLeft,
  Monitor,
  User,
} from "lucide-react"
import {
  openCashShiftAction,
  closeCashShiftAction,
} from "./actions"
import {
  BillCounter,
  BillCounts,
  calculateBillCounterTotal,
  formatBillBreakdownSummary,
} from "./bill-counter"
import { handleFormEnterNavigation } from "@/lib/utils/form-keyboard"

const REGISTER_PRESETS = ["Caja 1", "Caja 2", "Caja 3", "Mostrador"] as const

export interface ShiftRecord {
  id: string
  business_id: string
  opened_by: string
  closed_by: string | null
  opened_at: string
  closed_at: string | null
  initial_cash: number
  expected_cash: number | null
  actual_cash: number | null
  difference: number | null
  notes: string | null
  status: "open" | "closed"
  created_at: string
  register_name: string
}

export interface ShiftMetrics {
  shift_id: string
  status: string
  initial_cash: number
  opened_at: string
  cash_sales: number
  digital_sales: number
  total_sales: number
  sales_count: number
  expected_cash: number
}

export interface OpenShiftEntry {
  shift: ShiftRecord
  metrics: ShiftMetrics | null
  operatorName: string
}

interface CashRegisterViewProps {
  currentUserId: string
  openShifts: OpenShiftEntry[]
  inUseRegisterNames?: string[]
  historyShifts: ShiftRecord[]
  businessId: string
  currency: string
  userEmail: string
  userRole: string
}

function getDefaultRegisterName(currentInUseNames: string[]): string {
  const openNames = new Set(
    currentInUseNames.map((name) => name.trim().toLowerCase())
  )
  const firstAvailablePreset = REGISTER_PRESETS.find(
    (preset) => !openNames.has(preset.toLowerCase())
  )
  if (firstAvailablePreset) {
    return firstAvailablePreset
  }
  return `Caja ${currentInUseNames.length + 1}`
}

export function CashRegisterView({
  currentUserId,
  openShifts: initialOpenShifts,
  inUseRegisterNames: initialInUseRegisterNames,
  historyShifts: initialHistory,
  businessId,
  currency,
  userEmail,
  userRole,
}: CashRegisterViewProps) {
  const isCashier = userRole === "cashier"

  const [openShifts, setOpenShifts] = useState<OpenShiftEntry[]>(initialOpenShifts)
  const [inUseNames, setInUseNames] = useState<string[]>(() =>
    initialInUseRegisterNames ??
    initialOpenShifts.map((entry) => entry.shift.register_name)
  )
  const [historyShifts, setHistoryShifts] = useState<ShiftRecord[]>(initialHistory)

  const myOpenShiftEntry =
    openShifts.find((entry) => entry.shift.opened_by === currentUserId) || null
  const otherOpenShifts = openShifts.filter(
    (entry) => entry.shift.opened_by !== currentUserId
  )

  // Open Shift Modal State
  const [isOpenModalOpen, setIsOpenModalOpen] = useState(false)
  const [registerNameInput, setRegisterNameInput] = useState<string>(() =>
    getDefaultRegisterName(
      initialInUseRegisterNames ??
        initialOpenShifts.map((entry) => entry.shift.register_name)
    )
  )
  const [initialCashInput, setInitialCashInput] = useState<string>("10000")

  // Close Reconciliation Modal State (targets whichever shift is being closed)
  const [closingShiftEntry, setClosingShiftEntry] = useState<OpenShiftEntry | null>(null)
  const [countMode, setCountMode] = useState<"bills" | "direct">("bills")
  const [billCounts, setBillCounts] = useState<BillCounts>({})
  const [coinsAmount, setCoinsAmount] = useState<string>("")
  const [closeStep, setCloseStep] = useState<"count" | "confirm_diff">("count")
  const [countedCashInput, setCountedCashInput] = useState<string>("")
  const [notesInput, setNotesInput] = useState<string>("")

  // Transitions & Feedback
  const [isPending, startTransition] = useTransition()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const showNotification = (msg: string, isError = false) => {
    if (isError) {
      setErrorMsg(msg)
      setTimeout(() => setErrorMsg(null), 5000)
    } else {
      setSuccessMsg(msg)
      setTimeout(() => setSuccessMsg(null), 4000)
    }
  }

  const formatMoney = (amount: number) => {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: currency || "ARS",
      maximumFractionDigits: 2,
    }).format(amount)
  }

  const formatDate = (dateStr: string) => {
    return new Intl.DateTimeFormat("es-AR", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(dateStr))
  }

  // Open the "Open Shift" modal with smart default register name
  const handleLaunchOpenModal = () => {
    setRegisterNameInput(getDefaultRegisterName(inUseNames))
    setInitialCashInput("10000")
    setIsOpenModalOpen(true)
  }

  // Submit Open Shift
  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmedName = registerNameInput.trim()
    if (!trimmedName) {
      showNotification("Ingresá el nombre de la caja", true)
      return
    }

    const amount = parseFloat(initialCashInput)
    if (Number.isNaN(amount) || amount < 0) {
      showNotification("Ingresá un fondo inicial válido", true)
      return
    }

    startTransition(async () => {
      const res = await openCashShiftAction(businessId, amount, trimmedName)
      if (res.error) {
        showNotification(res.error, true)
      } else {
        const returnedName =
          typeof res.data?.register_name === "string" && res.data.register_name.trim()
            ? res.data.register_name.trim()
            : trimmedName

        const newShift: ShiftRecord = {
          id: res.data.id,
          business_id: businessId,
          opened_by: res.data.opened_by || currentUserId,
          closed_by: null,
          opened_at: res.data.opened_at,
          closed_at: null,
          initial_cash: Number(res.data.initial_cash),
          expected_cash: null,
          actual_cash: null,
          difference: null,
          notes: null,
          status: "open",
          created_at: res.data.created_at,
          register_name: returnedName,
        }

        const newMetrics: ShiftMetrics = {
          shift_id: newShift.id,
          status: "open",
          initial_cash: newShift.initial_cash,
          opened_at: newShift.opened_at,
          cash_sales: 0,
          digital_sales: 0,
          total_sales: 0,
          sales_count: 0,
          expected_cash: newShift.initial_cash,
        }

        setOpenShifts((prev) => [
          ...prev,
          { shift: newShift, metrics: newMetrics, operatorName: "Vos" },
        ])
        setInUseNames((prev) => [...prev, newShift.register_name])
        setIsOpenModalOpen(false)
        showNotification(
          `${newShift.register_name} abierta con fondo inicial de ${formatMoney(amount)}`
        )
      }
    })
  }

  // Open the "Close Shift" modal targeted at a specific open shift entry
  const handleOpenCloseModal = (entry: OpenShiftEntry) => {
    setBillCounts({})
    setCoinsAmount("")
    setCountMode("bills")
    setCloseStep("count")
    setCountedCashInput("")
    setNotesInput("")
    setClosingShiftEntry(entry)
  }

  const handleBillCountChange = (denomination: number, value: string) => {
    setBillCounts((prev) => ({
      ...prev,
      [denomination]: value,
    }))
  }

  const billsTotal = calculateBillCounterTotal(billCounts, coinsAmount)
  const parsedDirectCash = parseFloat(countedCashInput)
  const resolvedActualCash =
    countMode === "bills"
      ? billsTotal
      : Number.isNaN(parsedDirectCash)
      ? 0
      : parsedDirectCash

  const buildFinalCloseNotes = (userNotes: string) => {
    const trimmedNotes = userNotes.trim()
    const breakdown =
      countMode === "bills"
        ? formatBillBreakdownSummary(billCounts, coinsAmount)
        : ""
    return [trimmedNotes, breakdown].filter(Boolean).join(" ")
  }

  const submitCloseShift = (
    targetEntry: OpenShiftEntry,
    actual: number,
    expected: number,
    finalNotes: string
  ) => {
    const difference = actual - expected

    startTransition(async () => {
      const res = await closeCashShiftAction({
        shiftId: targetEntry.shift.id,
        actualCash: actual,
        expectedCash: expected,
        notes: finalNotes,
      })

      if (res.error) {
        showNotification(res.error, true)
      } else {
        const closedShift: ShiftRecord = {
          ...targetEntry.shift,
          status: "closed",
          closed_at: res.data.closed_at,
          expected_cash: expected,
          actual_cash: actual,
          difference,
          notes: finalNotes || null,
        }
        setHistoryShifts((prev) => [closedShift, ...prev])
        setOpenShifts((prev) =>
          prev.filter((item) => item.shift.id !== targetEntry.shift.id)
        )
        setInUseNames((prev) => {
          const targetLower = targetEntry.shift.register_name.trim().toLowerCase()
          const idx = prev.findIndex((n) => n.trim().toLowerCase() === targetLower)
          if (idx === -1) return prev
          return [...prev.slice(0, idx), ...prev.slice(idx + 1)]
        })
        setClosingShiftEntry(null)
        showNotification(
          isCashier
            ? `${targetEntry.shift.register_name} cerrada exitosamente. El arqueo quedó registrado para revisión.`
            : `${targetEntry.shift.register_name} cerrada exitosamente. Arqueo finalizado con diferencia: ${formatMoney(difference)}`
        )
      }
    })
  }

  const handleConfirmClose = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!closingShiftEntry) return

    let actual: number
    if (countMode === "bills") {
      actual = billsTotal
    } else {
      actual = parseFloat(countedCashInput)
      if (countedCashInput.trim() === "" || Number.isNaN(actual) || actual < 0) {
        showNotification("Ingresá un monto de efectivo contado válido", true)
        return
      }
    }

    if (actual < 0) {
      showNotification("Ingresá un monto de efectivo contado válido", true)
      return
    }

    const expected =
      closingShiftEntry.metrics?.expected_cash ?? closingShiftEntry.shift.initial_cash
    const diff = actual - expected

    // Cashier 2-step blind close flow
    if (isCashier) {
      if (closeStep === "count") {
        if (Math.abs(diff) <= 0.001) {
          submitCloseShift(
            closingShiftEntry,
            actual,
            expected,
            buildFinalCloseNotes(notesInput)
          )
          return
        }
        // Transition to Step 2 without revealing expected cash or discrepancy direction/amount
        setCloseStep("confirm_diff")
        return
      }

      // Step 2: confirm_diff
      if (notesInput.trim().length < 4) {
        showNotification(
          "Debés ingresar una observación de al menos 4 caracteres para confirmar el cierre",
          true
        )
        return
      }

      submitCloseShift(
        closingShiftEntry,
        actual,
        expected,
        buildFinalCloseNotes(notesInput)
      )
      return
    }

    // Owner / Manager / Admin direct reconciliation flow
    if (Math.abs(diff) > 0.001 && notesInput.trim().length < 4) {
      showNotification(
        "Debés ingresar un motivo o justificación cuando hay diferencia de caja",
        true
      )
      return
    }

    submitCloseShift(
      closingShiftEntry,
      actual,
      expected,
      buildFinalCloseNotes(notesInput)
    )
  }

  const openRegisterNamesSet = new Set(
    inUseNames.map((name) => name.trim().toLowerCase())
  )

  return (
    <div className="space-y-6">
      {/* Toast Notifications */}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="hover:text-[#1F1F1F]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="hover:text-[#1F1F1F]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active Shift Section: User's Own Register */}
      {myOpenShiftEntry ? (
        /* State B: USER HAS AN OPEN SHIFT */
        <div className="rounded-2xl bg-white border border-neutral-200 p-6 shadow-sm space-y-6">
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-neutral-200">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
                <Unlock className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                  <h2 className="text-xl font-bold text-[#1F1F1F]">Tu Caja Activa</h2>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#FE9820]/15 border border-[#FE9820]/30 text-[#D97706] text-xs font-bold">
                    <Monitor className="w-3.5 h-3.5" />
                    <span>{myOpenShiftEntry.shift.register_name}</span>
                  </span>
                </div>
                <p className="text-xs text-neutral-400 flex flex-wrap items-center gap-2 mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Iniciado el {formatDate(myOpenShiftEntry.shift.opened_at)}</span>
                  <span>•</span>
                  <span>Usuario: {userEmail}</span>
                </p>
              </div>
            </div>

            <button
              onClick={() => handleOpenCloseModal(myOpenShiftEntry)}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-500 to-red-600 hover:from-red-400 hover:to-red-500 text-white font-bold text-sm shadow-lg shadow-red-500/20 flex items-center gap-2 transition-all"
            >
              <Lock className="w-4 h-4" />
              <span>Cerrar Mi Caja</span>
            </button>
          </div>

          {/* Metric Cards Grid */}
          {isCashier ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Metric 1: Initial Cash */}
              <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80">
                <div className="flex items-center justify-between text-neutral-400 text-xs mb-1">
                  <span>Fondo Inicial</span>
                  <Banknote className="w-4 h-4 text-neutral-500" />
                </div>
                <p className="text-xl font-bold font-mono text-[#1F1F1F]">
                  {formatMoney(myOpenShiftEntry.shift.initial_cash)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">Efectivo de apertura</p>
              </div>

              {/* Metric 2: Recorded Operations */}
              <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80">
                <div className="flex items-center justify-between text-neutral-400 text-xs mb-1">
                  <span>Operaciones Registradas</span>
                  <Receipt className="w-4 h-4 text-neutral-500" />
                </div>
                <p className="text-xl font-bold font-mono text-[#1F1F1F]">
                  {myOpenShiftEntry.metrics?.sales_count ?? 0} ventas
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">Tickets emitidos en el turno</p>
              </div>

              {/* Metric 3: Blind Audit Active Indicator */}
              <div className="p-4 rounded-xl bg-neutral-100/80 border border-neutral-200">
                <div className="flex items-center justify-between text-neutral-600 text-xs mb-1">
                  <span className="font-semibold uppercase tracking-wider">Arqueo a ciegas activo</span>
                  <EyeOff className="w-4 h-4 text-neutral-500" />
                </div>
                <p className="text-sm font-semibold text-neutral-700 mt-1">
                  Totales de efectivo protegidos
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">
                  Contá el efectivo físico al cerrar tu turno
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Metric 1: Initial Cash */}
              <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80">
                <div className="flex items-center justify-between text-neutral-400 text-xs mb-1">
                  <span>Fondo Inicial</span>
                  <Banknote className="w-4 h-4 text-neutral-500" />
                </div>
                <p className="text-xl font-bold font-mono text-[#1F1F1F]">
                  {formatMoney(myOpenShiftEntry.shift.initial_cash)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">Efectivo de apertura</p>
              </div>

              {/* Metric 2: Cash Sales */}
              <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80">
                <div className="flex items-center justify-between text-neutral-400 text-xs mb-1">
                  <span>Ventas Efectivo</span>
                  <TrendingUp className="w-4 h-4 text-emerald-500" />
                </div>
                <p className="text-xl font-bold font-mono text-emerald-500">
                  {formatMoney(myOpenShiftEntry.metrics?.cash_sales ?? 0)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">Cobrado en mano</p>
              </div>

              {/* Metric 3: Digital Sales */}
              <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80">
                <div className="flex items-center justify-between text-neutral-400 text-xs mb-1">
                  <span>Ventas Digitales</span>
                  <CreditCard className="w-4 h-4 text-blue-500" />
                </div>
                <p className="text-xl font-bold font-mono text-blue-500">
                  {formatMoney(myOpenShiftEntry.metrics?.digital_sales ?? 0)}
                </p>
                <p className="text-[11px] text-neutral-500 mt-1">Transferencias y tarjetas</p>
              </div>

              {/* Metric 4: Expected Cash in Drawer */}
              <div className="p-4 rounded-xl bg-[#FE9820]/10 border border-[#FE9820]/30">
                <div className="flex items-center justify-between text-[#D97706] text-xs mb-1">
                  <span className="font-semibold uppercase tracking-wider">Efectivo Esperado</span>
                  <DollarSign className="w-4 h-4 text-[#FE9820]" />
                </div>
                <p className="text-2xl font-black font-mono text-[#D97706]">
                  {formatMoney(
                    myOpenShiftEntry.metrics?.expected_cash ?? myOpenShiftEntry.shift.initial_cash
                  )}
                </p>
                <p className="text-[11px] text-amber-600/80 mt-1">Fondo + Ventas en efectivo</p>
              </div>
            </div>
          )}

          {/* Quick info row */}
          <div className="p-3.5 rounded-xl bg-neutral-50/60 border border-neutral-200/60 flex items-center justify-between text-xs text-neutral-400">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-neutral-500" />
              <span>
                Total de operaciones registradas:{" "}
                <strong className="text-[#1F1F1F]">
                  {myOpenShiftEntry.metrics?.sales_count ?? 0} ventas
                </strong>
              </span>
            </div>
            {isCashier ? (
              <span className="inline-flex items-center gap-1.5 text-neutral-500 font-medium">
                <EyeOff className="w-3.5 h-3.5" />
                <span>Arqueo a ciegas activo</span>
              </span>
            ) : (
              <span>
                Volumen total facturado:{" "}
                <strong className="text-[#1F1F1F] font-mono">
                  {formatMoney(myOpenShiftEntry.metrics?.total_sales ?? 0)}
                </strong>
              </span>
            )}
          </div>
        </div>
      ) : (
        /* State A: USER DOES NOT HAVE AN OPEN SHIFT */
        <div className="rounded-2xl bg-white border border-neutral-200 p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4 text-center sm:text-left flex-col sm:flex-row">
            <div className="w-14 h-14 rounded-2xl bg-[#FE9820]/15 border border-[#FE9820]/30 flex items-center justify-center text-[#FE9820] flex-shrink-0 shadow-sm">
              <Lock className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#1F1F1F]">No tenés una caja abierta</h2>
              <p className="text-sm text-neutral-500 max-w-lg mt-1">
                Abrí tu propia terminal eligiendo la caja y el fondo inicial en efectivo para
                registrar tus ventas y arqueos de forma independiente.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLaunchOpenModal}
            className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-bold text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition-all flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
          >
            <Unlock className="w-4 h-4" />
            <span>Abrir Mi Caja</span>
          </button>
        </div>
      )}

      {/* Simultaneous Open Registers (Owner / Manager / Admin visibility) */}
      {!isCashier && otherOpenShifts.length > 0 && (
        <div className="rounded-2xl bg-white border border-neutral-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FE9820]/15 border border-[#FE9820]/30 flex items-center justify-center text-[#FE9820]">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-[#1F1F1F] text-base">
                  Otras Cajas Abiertas en Simultáneo
                </h3>
                <p className="text-xs text-neutral-500">
                  Terminales activas operadas por otros integrantes del equipo
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 text-xs font-bold">
              {otherOpenShifts.length} {otherOpenShifts.length === 1 ? "activa" : "activas"}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {otherOpenShifts.map((entry) => (
              <div
                key={entry.shift.id}
                className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FE9820]/15 border border-[#FE9820]/30 text-[#D97706] text-xs font-bold">
                        <Monitor className="w-3 h-3" />
                        {entry.shift.register_name}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 mt-1.5">
                      <span className="inline-flex items-center gap-1 font-medium text-neutral-700">
                        <User className="w-3.5 h-3.5 text-neutral-400" />
                        {entry.operatorName}
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-neutral-400" />
                        {formatDate(entry.shift.opened_at)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenCloseModal(entry)}
                    className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-600 font-bold text-xs flex items-center gap-1.5 transition-colors flex-shrink-0"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Cerrar Caja</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-neutral-200/80 text-xs">
                  <div>
                    <p className="text-neutral-400 text-[11px]">Ventas Efectivo</p>
                    <p className="font-mono font-bold text-emerald-600 mt-0.5">
                      {formatMoney(entry.metrics?.cash_sales ?? 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-neutral-400 text-[11px]">Ventas Digitales</p>
                    <p className="font-mono font-bold text-blue-600 mt-0.5">
                      {formatMoney(entry.metrics?.digital_sales ?? 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-neutral-400 text-[11px]">Esperado Cajón</p>
                    <p className="font-mono font-bold text-[#D97706] mt-0.5">
                      {formatMoney(entry.metrics?.expected_cash ?? entry.shift.initial_cash)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Historical Shift Log Table */}
      <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Landmark className="w-5 h-5 text-[#FE9820]" />
            <h3 className="font-bold text-[#1F1F1F] text-base">Historial de Turnos y Arqueos</h3>
          </div>
          <span className="text-xs text-neutral-500">
            {historyShifts.length} turnos cerrados
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/60 text-[11px] font-semibold text-neutral-400 uppercase tracking-wider">
                <th className="py-3 px-4">Caja</th>
                <th className="py-3 px-4">Fecha y Horarios</th>
                <th className="py-3 px-4 text-right">Fondo Inicial</th>
                <th className="py-3 px-4 text-right">Esperado</th>
                <th className="py-3 px-4 text-right">Real Contado</th>
                <th className="py-3 px-4 text-right">Diferencia</th>
                <th className="py-3 px-4">Observaciones / Notas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200/80">
              {historyShifts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-neutral-500">
                    <Clock className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="font-medium text-neutral-400">Sin historial de turnos</p>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      Los turnos cerrados con sus arqueos aparecerán detallados acá.
                    </p>
                  </td>
                </tr>
              ) : (
                historyShifts.map((shift) => {
                  const diff = shift.difference ?? 0
                  const isBalanced = Math.abs(diff) < 0.01
                  const isSurplus = diff > 0.01

                  return (
                    <tr key={shift.id} className="hover:bg-neutral-100/40 transition-colors">
                      {/* Register Badge */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-100 border border-neutral-200 text-xs font-semibold text-[#1F1F1F]">
                          <Monitor className="w-3.5 h-3.5 text-[#FE9820]" />
                          {shift.register_name}
                        </span>
                      </td>

                      {/* Dates */}
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#1F1F1F]">
                          {formatDate(shift.opened_at)}
                        </p>
                        {shift.closed_at ? (
                          <p className="text-xs text-neutral-500">
                            Cerrado: {formatDate(shift.closed_at)}
                          </p>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                            EN CURSO
                          </span>
                        )}
                      </td>

                      {/* Initial Cash */}
                      <td className="py-3.5 px-4 text-right font-mono text-neutral-500">
                        {formatMoney(shift.initial_cash)}
                      </td>

                      {/* Expected */}
                      <td className="py-3.5 px-4 text-right font-mono text-neutral-700">
                        {isCashier
                          ? "—"
                          : shift.expected_cash !== null
                          ? formatMoney(shift.expected_cash)
                          : "-"}
                      </td>

                      {/* Actual Counted */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-[#1F1F1F]">
                        {shift.actual_cash !== null ? formatMoney(shift.actual_cash) : "-"}
                      </td>

                      {/* Difference Badge */}
                      <td className="py-3.5 px-4 text-right">
                        {isCashier ? (
                          <span className="text-xs font-mono text-neutral-400">—</span>
                        ) : shift.status === "closed" ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold ${
                              isBalanced
                                ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/30"
                                : isSurplus
                                ? "bg-blue-500/10 text-blue-600 border border-blue-500/30"
                                : "bg-red-500/10 text-red-600 border border-red-500/30"
                            }`}
                          >
                            {isSurplus && "+"}
                            {formatMoney(diff)}
                          </span>
                        ) : (
                          <span className="text-xs text-neutral-500">-</span>
                        )}
                      </td>

                      {/* Notes */}
                      <td className="py-3.5 px-4">
                        {shift.notes ? (
                          <p className="text-xs text-neutral-700 max-w-xs truncate" title={shift.notes}>
                            {shift.notes}
                          </p>
                        ) : (
                          <span className="text-xs text-neutral-400 italic">Sin notas</span>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Open Register (Multi-Register Selector) */}
      {isOpenModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FE9820]/15 border border-[#FE9820]/30 flex items-center justify-center text-[#FE9820]">
                  <Unlock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-[#1F1F1F] text-base">Abrir Mi Caja</h3>
                  <p className="text-xs text-neutral-500">
                    Seleccioná la terminal e ingresá el efectivo de apertura
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpenModalOpen(false)}
                className="text-neutral-400 hover:text-[#1F1F1F]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleOpenShift}
              onKeyDown={handleFormEnterNavigation}
              className="space-y-4"
            >
              {/* Quick-select Register Chips */}
              <div>
                <span className="block text-xs font-semibold text-neutral-700 mb-2 uppercase tracking-wider">
                  Selección Rápida de Caja
                </span>
                <div className="flex flex-wrap gap-2">
                  {REGISTER_PRESETS.map((preset) => {
                    const isSelected =
                      registerNameInput.trim().toLowerCase() === preset.toLowerCase()
                    const isInUse = openRegisterNamesSet.has(preset.toLowerCase())

                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRegisterNameInput(preset)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                          isSelected
                            ? "bg-[#FE9820] border-[#FE9820] text-neutral-950 shadow-sm"
                            : isInUse
                            ? "bg-neutral-100 border-neutral-200 text-neutral-400 hover:border-neutral-300"
                            : "bg-neutral-50 border-neutral-200 text-neutral-700 hover:border-[#FE9820]/60"
                        }`}
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        <span>{preset}</span>
                        {isInUse && (
                          <span className="text-[10px] opacity-80">(en uso)</span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Custom Register Name Input */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5 uppercase tracking-wider">
                  Nombre de la Caja *
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={registerNameInput}
                  onChange={(e) => setRegisterNameInput(e.target.value)}
                  placeholder="Ej: Caja 1, Mostrador, Barra..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-sm font-semibold text-[#1F1F1F] placeholder-neutral-400 focus:outline-none focus:border-[#FE9820]"
                />
              </div>

              {/* Initial Cash Float */}
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5 uppercase tracking-wider">
                  Fondo Inicial en Efectivo ($)
                </label>
                <div className="relative">
                  <DollarSign className="w-5 h-5 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={initialCashInput}
                    onChange={(e) => setInitialCashInput(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-neutral-50 border border-neutral-200 text-lg font-mono font-bold text-[#1F1F1F] placeholder-neutral-500 focus:outline-none focus:border-[#FE9820]"
                  />
                </div>
              </div>

              {/* Quick Amount Shortcuts */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-neutral-500">Montos rápidos:</span>
                {[5000, 10000, 20000, 50000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setInitialCashInput(amt.toString())}
                    className="px-2.5 py-1 rounded-lg bg-neutral-50 border border-neutral-200 hover:border-neutral-300 text-xs font-mono text-neutral-700 transition-colors"
                  >
                    ${amt.toLocaleString("es-AR")}
                  </button>
                ))}
              </div>

              <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsOpenModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-neutral-200 text-neutral-500 hover:text-[#1F1F1F] text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-bold text-xs shadow-md shadow-amber-500/20 disabled:opacity-50 flex items-center gap-1.5 transition-all"
                >
                  {isPending ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5" />
                  )}
                  <span>Confirmar Apertura</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Cash Reconciliation and Shift Close */}
      {closingShiftEntry && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-500">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-[#1F1F1F] text-base">
                      Arqueo y Cierre de Caja
                    </h3>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FE9820]/15 border border-[#FE9820]/30 text-[#D97706] text-[11px] font-bold">
                      <Monitor className="w-3 h-3" />
                      {closingShiftEntry.shift.register_name}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400">
                    {isCashier
                      ? closeStep === "count"
                        ? "Ingresá el efectivo físico que contaste en el cajón"
                        : "Confirmá el cierre o volvé a contar"
                      : closingShiftEntry.shift.opened_by !== currentUserId
                      ? `Validá el efectivo físico de la caja de ${closingShiftEntry.operatorName}`
                      : "Validá el efectivo físico en cajón"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setClosingShiftEntry(null)}
                className="text-neutral-400 hover:text-[#1F1F1F]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Expected Balance Card (hidden for cashier) */}
            {!isCashier && (
              <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                <div>
                  <p className="text-xs text-neutral-400">Efectivo Teórico Esperado</p>
                  <p className="text-2xl font-black font-mono text-[#FE9820] mt-0.5">
                    {formatMoney(
                      closingShiftEntry.metrics?.expected_cash ??
                        closingShiftEntry.shift.initial_cash
                    )}
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-1">
                    Fondo Inicial ({formatMoney(closingShiftEntry.shift.initial_cash)}) + Ventas
                    Efectivo ({formatMoney(closingShiftEntry.metrics?.cash_sales ?? 0)})
                  </p>
                </div>
              </div>
            )}

            {/* Compact Count Mode Toggle (shown during count step or always for non-cashier) */}
            {(!isCashier || closeStep === "count") && (
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100 border border-neutral-200">
                <button
                  type="button"
                  onClick={() => setCountMode("bills")}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    countMode === "bills"
                      ? "bg-white text-[#1F1F1F] shadow-sm border border-neutral-200/80"
                      : "text-neutral-500 hover:text-[#1F1F1F]"
                  }`}
                >
                  <Calculator className="w-3.5 h-3.5" />
                  <span>Por billetes</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCountMode("direct")}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    countMode === "direct"
                      ? "bg-white text-[#1F1F1F] shadow-sm border border-neutral-200/80"
                      : "text-neutral-500 hover:text-[#1F1F1F]"
                  }`}
                >
                  <Hash className="w-3.5 h-3.5" />
                  <span>Monto directo</span>
                </button>
              </div>
            )}

            <form
              onSubmit={handleConfirmClose}
              onKeyDown={handleFormEnterNavigation}
              className="space-y-4"
            >
              {isCashier && closeStep === "confirm_diff" ? (
                <>
                  {/* Step 2: Blind Difference Confirmation */}
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-2">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                      <p className="text-xs leading-relaxed font-medium">
                        Detectamos una diferencia entre el efectivo declarado y el registro del
                        sistema. Podés volver a contar los billetes o confirmar el cierre dejando
                        una observación para el encargado.
                      </p>
                    </div>
                  </div>

                  {/* Declared Total */}
                  <div className="px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-600">
                      Efectivo declarado:
                    </span>
                    <span className="text-lg font-black font-mono text-[#1F1F1F]">
                      {formatMoney(resolvedActualCash)}
                    </span>
                  </div>

                  {/* Mandatory Observation */}
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Observación / Motivo *
                    </label>
                    <textarea
                      rows={3}
                      required
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                      placeholder="Dejá una observación para el encargado explicando lo ocurrido..."
                      className={`w-full px-3 py-2 rounded-xl bg-neutral-50 border text-xs text-[#1F1F1F] placeholder-neutral-500 focus:outline-none ${
                        notesInput.trim().length < 4
                          ? "border-amber-500/60 focus:border-amber-600"
                          : "border-neutral-200 focus:border-[#FE9820]"
                      }`}
                    />
                    {notesInput.trim().length < 4 && (
                      <p className="text-[11px] text-amber-700 mt-1">
                        La observación es obligatoria y debe tener al menos 4 caracteres.
                      </p>
                    )}
                  </div>

                  {/* Step 2 Actions */}
                  <div className="pt-3 border-t border-neutral-200 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setCloseStep("count")}
                      disabled={isPending}
                      className="px-4 py-2 rounded-xl border border-neutral-200 text-neutral-700 hover:bg-neutral-50 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Volver a contar</span>
                    </button>
                    <button
                      type="submit"
                      disabled={isPending}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-neutral-950 font-bold text-xs shadow-md shadow-amber-500/20 disabled:opacity-50 flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
                    >
                      {isPending ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                      <span>Confirmar cierre con diferencia</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  {/* Bill Counter or Direct Input */}
                  {countMode === "bills" ? (
                    <BillCounter
                      counts={billCounts}
                      onChangeCount={handleBillCountChange}
                      coinsAmount={coinsAmount}
                      onChangeCoins={setCoinsAmount}
                      total={billsTotal}
                      formatMoney={formatMoney}
                    />
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                        Efectivo Real Contado en Cajón ($) *
                      </label>
                      <div className="relative">
                        <DollarSign className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="number"
                          step="any"
                          min="0"
                          required
                          value={countedCashInput}
                          onChange={(e) => setCountedCashInput(e.target.value)}
                          placeholder="0.00"
                          className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-lg font-mono font-bold text-[#1F1F1F] focus:outline-none focus:border-[#FE9820]"
                        />
                      </div>
                    </div>
                  )}

                  {/* Dynamic Discrepancy Indicator & Notes (hidden for cashier) */}
                  {!isCashier && (() => {
                    const expected =
                      closingShiftEntry.metrics?.expected_cash ??
                      closingShiftEntry.shift.initial_cash
                    const diff = resolvedActualCash - expected
                    const isBalanced = Math.abs(diff) <= 0.001
                    const isSurplus = diff > 0.001
                    const hasDiff = Math.abs(diff) > 0.001

                    return (
                      <>
                        <div
                          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs ${
                            isBalanced
                              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700"
                              : isSurplus
                              ? "bg-blue-500/10 border-blue-500/30 text-blue-700"
                              : "bg-red-500/10 border-red-500/30 text-red-700"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            {isBalanced ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <AlertTriangle className="w-4 h-4" />
                            )}
                            <span className="font-semibold">
                              {isBalanced
                                ? "Caja Cuadrada (Sin diferencias)"
                                : isSurplus
                                ? "Sobrante de caja detectado"
                                : "Faltante de caja detectado"}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-sm">
                            {isSurplus && "+"}
                            {formatMoney(diff)}
                          </span>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-neutral-700 mb-1">
                            {hasDiff
                              ? "Motivo / Justificación de la diferencia *"
                              : "Notas de Cierre (Opcional)"}
                          </label>
                          <textarea
                            rows={2}
                            required={hasDiff}
                            value={notesInput}
                            onChange={(e) => setNotesInput(e.target.value)}
                            placeholder={
                              hasDiff
                                ? "Explicá el motivo del faltante o sobrante (obligatorio)..."
                                : "Observaciones del turno..."
                            }
                            className={`w-full px-3 py-2 rounded-xl bg-neutral-50 border text-xs text-[#1F1F1F] placeholder-neutral-500 focus:outline-none ${
                              hasDiff && notesInput.trim().length < 4
                                ? "border-red-500/50 focus:border-red-500"
                                : "border-neutral-200 focus:border-[#FE9820]"
                            }`}
                          />
                          {hasDiff && notesInput.trim().length < 4 && (
                            <p className="text-[11px] text-red-500 mt-1">
                              La justificación debe tener al menos 4 caracteres.
                            </p>
                          )}
                        </div>
                      </>
                    )
                  })()}

                  {/* Modal Actions */}
                  <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setClosingShiftEntry(null)}
                      className="px-4 py-2 rounded-xl border border-neutral-200 text-neutral-500 hover:text-[#1F1F1F] text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={isPending}
                      className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs shadow-md shadow-red-600/20 disabled:opacity-50 flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"
                    >
                      {isPending ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isCashier ? "Verificar y Cerrar Caja" : "Confirmar Cierre de Caja"}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
