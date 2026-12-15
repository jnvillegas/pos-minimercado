"use client"

import React, { useState, useMemo, useTransition, useEffect } from "react"
import { useRouter } from "next/navigation"
import {
  Package,
  Plus,
  Search,
  Upload,
  Download,
  AlertTriangle,
  TrendingUp,
  DollarSign,
  Edit2,
  Trash2,
  Check,
  X,
  FileSpreadsheet,
  Layers,
  Barcode,
  RefreshCw,
  Tag,
  Sparkles,
  Truck,
  Scale,
  History,
  ChevronDown,
  Boxes,
} from "lucide-react"
import Link from "next/link"
import {
  createProductAction,
  updateProductAction,
  deleteProductAction,
  createCategoryAction,
  adjustStockAction,
  importProductsAction,
  InventoryMovementRecord,
} from "./actions"
import { ProductInput, SpreadsheetProductRow } from "@/lib/validations/product"
import { getBusinessTheme, BusinessTheme } from "@/lib/theme/business-theme"
import { handleFormEnterNavigation } from "@/lib/utils/form-keyboard"
import { formatPackLabel } from "@/lib/utils/wholesale-pricing"
import {
  barcodesMatch,
  normalizeBarcodeForStorage,
  normalizeBarcodeKey,
  normalizeProductNameForDisplay,
  normalizeProductNameKey,
} from "@/lib/utils/product-normalization"
import {
  exportSheetsToExcel,
  readSpreadsheetFile,
} from "@/lib/utils/excel-export"

export interface ProductRecord {
  id: string
  name: string
  barcode: string | null
  category_id: string | null
  supplier_id: string | null
  sale_unit?: "unit" | "kg"
  cost_price: number
  sale_price: number
  wholesale_price?: number | null
  wholesale_min_qty?: number | null
  pack_label?: string | null
  stock: number
  min_stock: number
  image_url: string | null
  is_active: boolean
}

export interface CategoryRecord {
  id: string
  name: string
}

export interface SupplierRecordOption {
  id: string
  name: string
}

const MOVEMENT_BADGE_MAP: Record<
  InventoryMovementRecord["movement_type"],
  { label: string; className: string }
> = {
  created: {
    label: "Alta",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  edited: {
    label: "Edición",
    className: "bg-blue-50 text-blue-700 border-blue-200",
  },
  adjustment: {
    label: "Ajuste",
    className: "bg-amber-50 text-amber-700 border-amber-200",
  },
  deleted: {
    label: "Baja",
    className: "bg-red-50 text-red-700 border-red-200",
  },
}

const MOVEMENT_REASON_LABELS: Record<string, string> = {
  intake: "Ingreso de mercadería",
  shrinkage: "Merma / Producto roto / Vencido",
  audit_correction: "Corrección por inventario físico",
  manual_adjustment: "Ajuste manual",
}

function translateMovementReason(reason: string): string {
  const trimmed = reason.trim()
  if (!trimmed) return "—"
  return MOVEMENT_REASON_LABELS[trimmed] || trimmed
}

function formatMovementDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

function formatStockQuantity(value: number): string {
  return new Intl.NumberFormat("es-AR", {
    maximumFractionDigits: 3,
  }).format(value)
}

interface InventoryManagerProps {
  initialProducts: ProductRecord[]
  initialCategories: CategoryRecord[]
  initialSuppliers?: SupplierRecordOption[]
  initialMovements?: InventoryMovementRecord[]
  canViewHistory?: boolean
  businessId: string
  currency: string
  industry?: string | null
}

export function InventoryManager({
  initialProducts,
  initialCategories,
  initialSuppliers = [],
  initialMovements = [],
  canViewHistory = false,
  businessId,
  currency,
  industry,
}: InventoryManagerProps) {
  const router = useRouter()
  const theme = getBusinessTheme(industry)
  const [activeTab, setActiveTab] = useState<"catalog" | "history">("catalog")
  const [products, setProducts] = useState<ProductRecord[]>(initialProducts)
  const [categories, setCategories] = useState<CategoryRecord[]>(initialCategories)
  const [suppliers] = useState<SupplierRecordOption[]>(initialSuppliers || [])
  const [movements, setMovements] = useState<InventoryMovementRecord[]>(initialMovements)
  const [historyFilter, setHistoryFilter] = useState<
    "all" | InventoryMovementRecord["movement_type"]
  >("all")
  const [historySearch, setHistorySearch] = useState("")
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedCategory, setSelectedCategory] = useState<string>("all")
  const [selectedSupplier, setSelectedSupplier] = useState<string>("all")
  const [showLowStockOnly, setShowLowStockOnly] = useState(false)

  useEffect(() => {
    setMovements(initialMovements)
  }, [initialMovements])

  useEffect(() => {
    setProducts(initialProducts)
  }, [initialProducts])

  // Sync supplier from URL param ?supplier=xxx
  React.useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      const supp = params.get("supplier")
      if (supp) {
        setSelectedSupplier(supp)
      }
    }
  }, [])

  const supplierMap = useMemo(() => {
    const map = new Map<string, string>()
    suppliers.forEach((s) => map.set(s.id, s.name))
    return map
  }, [suppliers])

  // Modals
  const [isProductModalOpen, setIsProductModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<ProductRecord | null>(null)
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [quickAdjustProduct, setQuickAdjustProduct] = useState<ProductRecord | null>(null)

  // State transitions
  const [, startTransition] = useTransition()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [isExportingExcel, setIsExportingExcel] = useState(false)

  const showNotification = (msg: string, isError = false) => {
    if (isError) {
      setErrorMsg(msg)
      setTimeout(() => setErrorMsg(null), 5000)
    } else {
      setSuccessMsg(msg)
      setTimeout(() => setSuccessMsg(null), 4000)
    }
  }

  // Currency Formatter
  const formatMoney = (amount: number) => {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: currency || "ARS",
      maximumFractionDigits: 2,
    }).format(amount)
  }

  // Category mapping
  const categoryMap = useMemo(() => {
    const map = new Map<string, string>()
    categories.forEach((c) => map.set(c.id, c.name))
    return map
  }, [categories])

  // KPIs
  const totalProducts = products.length
  const totalValuation = useMemo(() => {
    return products.reduce((acc, p) => acc + p.stock * p.cost_price, 0)
  }, [products])
  const lowStockCount = useMemo(() => {
    return products.filter((p) => p.stock <= p.min_stock).length
  }, [products])

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      // Category filter
      if (selectedCategory !== "all" && p.category_id !== selectedCategory) {
        return false
      }
      // Supplier filter
      if (selectedSupplier !== "all" && p.supplier_id !== selectedSupplier) {
        return false
      }
      // Low stock filter
      if (showLowStockOnly && p.stock > p.min_stock) {
        return false
      }
      // Search query
      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase().trim()
        const matchesName = p.name.toLowerCase().includes(q)
        const matchesBarcode = p.barcode ? p.barcode.toLowerCase().includes(q) : false
        return matchesName || matchesBarcode
      }
      return true
    })
  }, [products, selectedCategory, selectedSupplier, showLowStockOnly, searchQuery])

  // Filtered Stock Movements
  const filteredMovements = useMemo(() => {
    const q = historySearch.trim().toLowerCase()
    return movements.filter((m) => {
      if (historyFilter !== "all" && m.movement_type !== historyFilter) {
        return false
      }
      if (q !== "") {
        const translatedReason = translateMovementReason(m.reason).toLowerCase()
        return (
          m.product_name.toLowerCase().includes(q) ||
          m.actor_label.toLowerCase().includes(q) ||
          m.reason.toLowerCase().includes(q) ||
          translatedReason.includes(q)
        )
      }
      return true
    })
  }, [movements, historyFilter, historySearch])

  // Handlers for Products
  const handleOpenCreateModal = () => {
    setEditingProduct(null)
    setIsProductModalOpen(true)
  }

  const handleOpenEditModal = (product: ProductRecord) => {
    setEditingProduct(product)
    setIsProductModalOpen(true)
  }

  const handleDeleteProduct = async (product: ProductRecord) => {
    if (!confirm(`¿Estás seguro de eliminar "${product.name}"?`)) return

    startTransition(async () => {
      const res = await deleteProductAction(product.id, businessId)
      if (res.error) {
        showNotification(res.error, true)
      } else {
        setProducts((prev) => prev.filter((p) => p.id !== product.id))
        showNotification(`Producto "${product.name}" eliminado correctamente`)
        if (canViewHistory) router.refresh()
      }
    })
  }

  // Quick Stock Adjustment
  const handleApplyStockAdjustment = async (
    product: ProductRecord,
    delta: number,
    reason: string
  ) => {
    startTransition(async () => {
      const res = await adjustStockAction(product.id, delta, reason)
      if (res.error) {
        showNotification(res.error, true)
      } else {
        const updated = res.data
        setProducts((prev) =>
          prev.map((p) =>
            p.id === product.id ? { ...p, stock: Number(updated.stock) } : p
          )
        )
        setQuickAdjustProduct(null)
        showNotification(`Stock de "${product.name}" actualizado a ${updated.stock}`)
        if (canViewHistory) router.refresh()
      }
    })
  }

  // Template Download
  const handleDownloadTemplate = async () => {
    try {
      const templateData = [
        {
          Nombre: "Detergente Magistral 500ml",
          CodigoDeBarras: "7791290001015",
          Categoria: "Lavandería y Limpieza",
          PrecioCosto: 1400,
          PrecioVenta: 2200,
          "Precio Mayorista": 1950,
          "Minimo Mayorista": 6,
          Presentacion: "Pack",
          Stock: 25,
          StockMinimo: 5,
        },
        {
          Nombre: "Galletitas Oreo 118g",
          CodigoDeBarras: "7791290002029",
          Categoria: "Almacén y Galletitas",
          PrecioCosto: 950,
          PrecioVenta: 1500,
          "Precio Mayorista": 1300,
          "Minimo Mayorista": 12,
          Presentacion: "Display",
          Stock: 18,
          StockMinimo: 6,
        },
        {
          Nombre: "Coca-Cola 2.25L",
          CodigoDeBarras: "7791290003019",
          Categoria: "Bebidas",
          PrecioCosto: 2100,
          PrecioVenta: 3200,
          "Precio Mayorista": "",
          "Minimo Mayorista": "",
          Presentacion: "",
          Stock: 12,
          StockMinimo: 4,
        },
      ]

      await exportSheetsToExcel(
        [
          {
            name: "Plantilla_Productos",
            rows: templateData,
            headers: [
              "Nombre",
              "CodigoDeBarras",
              "Categoria",
              "PrecioCosto",
              "PrecioVenta",
              "Precio Mayorista",
              "Minimo Mayorista",
              "Presentacion",
              "Stock",
              "StockMinimo",
            ],
          },
        ],
        "plantilla_importacion_productos.xlsx"
      )
    } catch {
      showNotification("No se pudo generar la plantilla Excel. Intentá nuevamente.", true)
    }
  }

  // Catalog Export to Excel
  const handleExportExcel = async () => {
    if (isExportingExcel) return
    setIsExportingExcel(true)
    try {
      const exportRows = filteredProducts.map((p) => ({
        Nombre: p.name,
        CodigoDeBarras: p.barcode ?? "",
        Categoria: p.category_id ? categoryMap.get(p.category_id) || "" : "",
        Proveedor: p.supplier_id ? supplierMap.get(p.supplier_id) || "" : "",
        "Unidad de Venta": p.sale_unit === "kg" ? "Kg" : "Unidad",
        PrecioCosto: Number(p.cost_price ?? 0),
        PrecioVenta: Number(p.sale_price ?? 0),
        "Precio Mayorista": p.wholesale_price != null ? Number(p.wholesale_price) : "",
        "Minimo Mayorista": p.wholesale_min_qty != null ? Number(p.wholesale_min_qty) : "",
        Presentacion: p.pack_label ?? "",
        Stock: Number(p.stock ?? 0),
        StockMinimo: Number(p.min_stock ?? 0),
      }))

      const todaySlug = new Date().toISOString().slice(0, 10)
      await exportSheetsToExcel(
        [
          {
            name: "Inventario",
            rows: exportRows,
            headers: [
              "Nombre",
              "CodigoDeBarras",
              "Categoria",
              "Proveedor",
              "Unidad de Venta",
              "PrecioCosto",
              "PrecioVenta",
              "Precio Mayorista",
              "Minimo Mayorista",
              "Presentacion",
              "Stock",
              "StockMinimo",
            ],
          },
        ],
        `inventario_productos_${todaySlug}.xlsx`
      )
      showNotification(
        `Catálogo exportado a Excel (${exportRows.length} ${exportRows.length === 1 ? "producto" : "productos"}).`
      )
    } catch {
      showNotification("No se pudo exportar el inventario a Excel. Intentá nuevamente.", true)
    } finally {
      setIsExportingExcel(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Notifications */}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-sm flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="hover:text-[#1E293B]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-sm flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <Check className="w-5 h-5 flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="hover:text-[#1E293B]">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tab Switcher (only for Owner / Manager / Platform Admin) */}
      {canViewHistory && (
        <div className="inline-flex p-1 rounded-xl bg-white border border-neutral-200 shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab("catalog")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "catalog"
                ? "bg-[#1663A8] text-white shadow-sm"
                : "text-neutral-500 hover:text-[#1E293B]"
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Catálogo</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "history"
                ? "bg-[#1663A8] text-white shadow-sm"
                : "text-neutral-500 hover:text-[#1E293B]"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Historial de Stock</span>
            {movements.length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  activeTab === "history"
                    ? "bg-white/20 text-white"
                    : "bg-neutral-100 text-neutral-600"
                }`}
              >
                {movements.length}
              </span>
            )}
          </button>
        </div>
      )}

      {(!canViewHistory || activeTab === "catalog") && (
        <>
          {/* KPI Cards Header */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Card 1: Total Products */}
        <div className="p-5 rounded-2xl bg-white border border-neutral-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
              Total Productos
            </p>
            <h3 className="text-2xl font-bold text-[#1E293B] mt-1">{totalProducts}</h3>
            <p className="text-xs text-neutral-500 mt-1">Activos en catálogo</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-[#1663A8]/10 border border-[#1663A8]/20 flex items-center justify-center text-[#1663A8]">
            <Package className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Total Valuation at Cost */}
        <div className="p-5 rounded-2xl bg-white border border-neutral-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
              Valor del Inventario (Costo)
            </p>
            <h3 className="text-2xl font-bold text-[#1E293B] mt-1">
              {formatMoney(totalValuation)}
            </h3>
            <p className="text-xs text-neutral-500 mt-1">Capital en mercadería</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            <DollarSign className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Low Stock Warning */}
        <div
          onClick={() => setShowLowStockOnly((prev) => !prev)}
          className={`p-5 rounded-2xl border shadow-sm flex items-center justify-between cursor-pointer transition-all ${
            showLowStockOnly
              ? "bg-red-500/15 border-red-500/50 ring-2 ring-red-500/30"
              : lowStockCount > 0
              ? "bg-white border-red-500/30 hover:border-red-500/50"
              : "bg-white border-neutral-200"
          }`}
        >
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-medium text-neutral-500 uppercase tracking-wider">
                Stock Bajo / Reposición
              </p>
              {lowStockCount > 0 && (
                <span className="inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/30">
                  ALERTA
                </span>
              )}
            </div>
            <h3
              className={`text-2xl font-bold mt-1 ${
                lowStockCount > 0 ? "text-red-400" : "text-[#1E293B]"
              }`}
            >
              {lowStockCount}
            </h3>
            <p className="text-xs text-neutral-500 mt-1">
              {showLowStockOnly ? "Filtrado activo (clic para quitar)" : "Productos bajo el mínimo"}
            </p>
          </div>
          <div
            className={`w-12 h-12 rounded-xl border flex items-center justify-center ${
              lowStockCount > 0
                ? "bg-red-500/10 border-red-500/30 text-red-400"
                : "bg-neutral-100 border-neutral-200 text-neutral-600"
            }`}
          >
            <AlertTriangle className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Main Toolbar & Actions */}
      <div className="p-4 rounded-2xl bg-white border border-neutral-200 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {/* Search Bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={theme.placeholders.productSearch}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#1E293B] placeholder-neutral-500 focus:outline-none focus:border-[#1663A8] transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-[#1E293B] text-xs"
              >
                Limpiar
              </button>
            )}
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filtrar por categoría"
              className="px-3 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-neutral-800 focus:outline-none focus:border-[#1663A8] cursor-pointer"
            >
              <option value="all">Todas las Categorías</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Supplier Filter */}
            {suppliers.length > 0 && (
              <select
                value={selectedSupplier}
                onChange={(e) => setSelectedSupplier(e.target.value)}
                aria-label="Filtrar por proveedor"
                className="px-3 py-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-neutral-800 focus:outline-none focus:border-purple-500 cursor-pointer"
              >
                <option value="all">Todos los Proveedores</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}

            {/* Quick Low Stock Toggle */}
            <button
              onClick={() => setShowLowStockOnly((prev) => !prev)}
              className={`px-3 py-2.5 rounded-xl border text-sm font-medium flex items-center gap-2 transition-all whitespace-nowrap ${
                showLowStockOnly
                  ? "bg-red-500/20 border-red-500/50 text-red-300"
                  : "bg-neutral-50 border-neutral-200 text-neutral-400 hover:text-[#1E293B] hover:border-neutral-300"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Solo Stock Bajo</span>
            </button>
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-neutral-200/80">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsCategoryModalOpen(true)}
              className="px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-medium text-neutral-700 hover:text-[#1E293B] hover:border-neutral-300 transition-all flex items-center gap-1.5"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>+ Nueva Categoría</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExportingExcel}
              title="Exportar catálogo actual a Excel (.xlsx)"
              className="px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-medium text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50/50 disabled:opacity-50 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{isExportingExcel ? "Exportando..." : "Exportar Excel"}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              title="Descargar plantilla Excel para importación"
              className="px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-medium text-neutral-700 hover:text-[#1E293B] hover:border-neutral-300 transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Plantilla Excel</span>
            </button>

            <button
              onClick={() => setIsImportModalOpen(true)}
              className="px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-medium text-[#1663A8] hover:border-[#1663A8]/40 transition-all flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importar Excel / CSV</span>
            </button>
          </div>

          <button
            onClick={handleOpenCreateModal}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-bold text-sm shadow-md shadow-[#1663A8]/20 flex items-center gap-2 transition-all"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Nuevo Producto</span>
          </button>
        </div>
      </div>

      {/* Products Data Table */}
      <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/60 text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                <th className="py-3.5 px-4">Producto</th>
                <th className="py-3.5 px-4">Categoría</th>
                <th className="py-3.5 px-4 text-right">Costo</th>
                <th className="py-3.5 px-4 text-right">Venta</th>
                <th className="py-3.5 px-4 text-right">Margen %</th>
                <th className="py-3.5 px-4 text-center">Stock</th>
                <th className="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/60 text-sm">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-500">
                    <Package className="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p className="font-medium text-neutral-400">
                      No se encontraron productos
                    </p>
                    <p className="text-xs text-neutral-500 mt-1">
                      {searchQuery || selectedCategory !== "all" || showLowStockOnly
                        ? "Probá ajustando los filtros de búsqueda"
                        : "Agregá tu primer producto o importá desde un Excel"}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const isLowStock = p.stock <= p.min_stock
                  const marginPct =
                    p.sale_price > 0
                      ? Math.round(
                          ((p.sale_price - p.cost_price) / p.sale_price) * 100
                        )
                      : 0

                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-neutral-100/40 transition-colors group"
                    >
                      {/* Product Name & Barcode */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-[#1663A8]/10 border border-[#1663A8]/20 flex items-center justify-center text-[#1663A8] flex-shrink-0">
                            {p.image_url ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={p.image_url}
                                alt={p.name}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover rounded-xl"
                              />
                            ) : (
                              <Package className="w-5 h-5 opacity-70" />
                            )}
                          </div>
                          <div>
                            <p className="font-semibold text-[#1E293B] group-hover:text-[#1663A8] transition-colors">
                              {p.name}
                            </p>
                            {p.barcode ? (
                              <p className="text-xs text-neutral-400 font-mono flex items-center gap-1 mt-0.5">
                                <Barcode className="w-3 h-3 text-neutral-500" />
                                <span>{p.barcode}</span>
                              </p>
                            ) : (
                              <p className="text-[11px] text-neutral-600 italic">
                                Sin código
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Category & Supplier Badge */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          {p.category_id && categoryMap.has(p.category_id) ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-neutral-100 text-neutral-700 border border-neutral-200">
                              <Tag className="w-3 h-3 text-amber-500" />
                              {categoryMap.get(p.category_id)}
                            </span>
                          ) : (
                            <span className="text-xs text-neutral-400">General</span>
                          )}

                          {p.supplier_id && supplierMap.has(p.supplier_id) && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-100">
                              <Truck className="w-2.5 h-2.5 text-purple-500" />
                              <span>{supplierMap.get(p.supplier_id)}</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Cost Price */}
                      <td className="py-3.5 px-4 text-right font-mono text-neutral-400">
                        {formatMoney(p.cost_price)}
                        {p.sale_unit === "kg" && (
                          <span className="text-[10px] font-sans text-neutral-400 ml-0.5">/ kg</span>
                        )}
                      </td>

                      {/* Sale Price */}
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-[#1E293B]">
                        <div>
                          {formatMoney(p.sale_price)}
                          {p.sale_unit === "kg" && (
                            <span className="text-[10px] font-sans font-semibold text-neutral-500 ml-0.5">
                              / kg
                            </span>
                          )}
                        </div>
                        {p.wholesale_price != null && (
                          <div className="mt-0.5 flex justify-end">
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-sans font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                              May: {formatMoney(p.wholesale_price)}
                              {p.wholesale_min_qty != null ? ` (x${p.wholesale_min_qty})` : ""}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Margin % */}
                      <td className="py-3.5 px-4 text-right">
                        <span
                          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-xs font-semibold ${
                            marginPct >= 40
                              ? "bg-emerald-500/10 text-emerald-400"
                              : marginPct >= 20
                              ? "bg-[#1663A8]/10 text-[#1663A8]"
                              : "bg-neutral-100 text-neutral-600"
                          }`}
                        >
                          <TrendingUp className="w-3 h-3" />
                          {marginPct}%
                        </span>
                      </td>

                      {/* Stock & Quick Adjustment */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => handleApplyStockAdjustment(p, -1, "shrinkage")}
                            title={p.sale_unit === "kg" ? "Restar 1 kg" : "Restar 1 unidad"}
                            className="w-6 h-6 rounded-md bg-neutral-100 hover:bg-neutral-200 text-neutral-700 hover:text-[#1E293B] border border-neutral-200 flex items-center justify-center text-xs font-bold transition-colors"
                          >
                            -
                          </button>

                          <button
                            onClick={() => setQuickAdjustProduct(p)}
                            title="Ajuste rápido de stock"
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono border transition-all ${
                              isLowStock
                                ? "bg-red-500/15 text-red-400 border-red-500/30 hover:border-red-500"
                                : "bg-neutral-50 text-[#1E293B] border-neutral-200 hover:border-neutral-400"
                            }`}
                          >
                            {p.stock}
                            {p.sale_unit === "kg" ? " kg" : ""}
                            {isLowStock && (
                              <span className="ml-1 text-[10px] text-red-400">⚠️</span>
                            )}
                          </button>

                          <button
                            onClick={() => handleApplyStockAdjustment(p, 1, "intake")}
                            title={p.sale_unit === "kg" ? "Sumar 1 kg" : "Sumar 1 unidad"}
                            className="w-6 h-6 rounded-md bg-neutral-100 hover:bg-neutral-200 text-neutral-700 hover:text-[#1E293B] border border-neutral-200 flex items-center justify-center text-xs font-bold transition-colors"
                          >
                            +
                          </button>
                        </div>
                        {isLowStock && (
                          <p className="text-[10px] text-red-400 mt-0.5">
                            Mín: {p.min_stock}
                            {p.sale_unit === "kg" ? " kg" : ""}
                          </p>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenEditModal(p)}
                            title="Editar producto"
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-[#1663A8] hover:bg-neutral-100 transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(p)}
                            title="Eliminar producto"
                            className="p-1.5 rounded-lg text-neutral-400 hover:text-red-400 hover:bg-neutral-100 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Stock History Audit Tab */}
      {canViewHistory && activeTab === "history" && (
        <div className="space-y-4">
          {/* History Filters & Search */}
          <div className="p-4 rounded-2xl bg-white border border-neutral-200 shadow-sm space-y-3">
            <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: "Todos" },
                    { id: "created", label: "Altas" },
                    { id: "edited", label: "Ediciones" },
                    { id: "adjustment", label: "Ajustes" },
                    { id: "deleted", label: "Bajas" },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setHistoryFilter(pill.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                      historyFilter === pill.id
                        ? "bg-[#1663A8] text-white border-[#1663A8] shadow-sm"
                        : "bg-neutral-50 text-neutral-600 border-neutral-200 hover:text-[#1E293B] hover:border-neutral-300"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-80">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Buscar producto, usuario o motivo..."
                  className="w-full pl-10 pr-14 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#1E293B] placeholder-neutral-500 focus:outline-none focus:border-[#1663A8] transition-colors"
                />
                {historySearch && (
                  <button
                    type="button"
                    onClick={() => setHistorySearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-[#1E293B] text-xs"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Audit Trail Table */}
          <div className="rounded-2xl bg-white border border-neutral-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 bg-neutral-50/60 text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
                    <th className="py-3.5 px-4">Fecha / Hora</th>
                    <th className="py-3.5 px-4">Usuario</th>
                    <th className="py-3.5 px-4">Acción</th>
                    <th className="py-3.5 px-4">Producto</th>
                    <th className="py-3.5 px-4 text-right">Cambio</th>
                    <th className="py-3.5 px-4 text-center">Stock</th>
                    <th className="py-3.5 px-4">Motivo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-sm">
                  {filteredMovements.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-neutral-500">
                        <History className="w-10 h-10 mx-auto mb-2 opacity-30" />
                        <p className="font-medium text-neutral-500">
                          No hay movimientos de stock registrados
                        </p>
                        <p className="text-xs text-neutral-400 mt-1">
                          {historySearch || historyFilter !== "all"
                            ? "Probá ajustando los filtros de búsqueda"
                            : "Las altas, ediciones, ajustes manuales y bajas aparecerán acá"}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredMovements.map((m) => {
                      const badge = MOVEMENT_BADGE_MAP[m.movement_type] || MOVEMENT_BADGE_MAP.adjustment
                      const delta = Number(m.quantity_delta || 0)
                      const deltaLabel =
                        delta > 0
                          ? `+${formatStockQuantity(delta)}`
                          : delta < 0
                          ? formatStockQuantity(delta)
                          : "—"

                      return (
                        <tr key={m.id} className="hover:bg-neutral-50/70 transition-colors">
                          <td className="py-3 px-4 text-xs text-neutral-600 whitespace-nowrap font-mono">
                            {formatMovementDateTime(m.created_at)}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium text-[#1E293B] whitespace-nowrap">
                            {m.actor_label || "Usuario"}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold text-[#1E293B]">
                            {m.product_name}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono font-bold whitespace-nowrap ${
                              delta > 0
                                ? "text-emerald-600"
                                : delta < 0
                                ? "text-red-600"
                                : "text-neutral-400"
                            }`}
                          >
                            {deltaLabel}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-xs text-neutral-600 whitespace-nowrap">
                            {formatStockQuantity(m.stock_before)} → {formatStockQuantity(m.stock_after)}
                          </td>
                          <td className="py-3 px-4 text-xs text-neutral-600">
                            {translateMovementReason(m.reason)}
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
      )}

      {/* Modal: Create & Edit Product */}
      {isProductModalOpen && (
        <ProductFormModal
          key={editingProduct?.id || "new"}
          product={editingProduct}
          existingProducts={products}
          categories={categories}
          suppliers={suppliers}
          businessId={businessId}
          placeholders={theme.placeholders}
          onClose={() => setIsProductModalOpen(false)}
          onSwitchToEdit={(existing) => setEditingProduct(existing)}
          onSaved={(savedProduct, isNew) => {
            if (isNew) {
              setProducts((prev) => [savedProduct, ...prev])
              showNotification(`Producto "${savedProduct.name}" creado con éxito`)
            } else {
              setProducts((prev) =>
                prev.map((p) => (p.id === savedProduct.id ? savedProduct : p))
              )
              showNotification(`Producto "${savedProduct.name}" actualizado`)
            }
            setIsProductModalOpen(false)
            if (canViewHistory) router.refresh()
          }}
          onOpenNewCategory={() => setIsCategoryModalOpen(true)}
        />
      )}

      {/* Modal: New Category */}
      {isCategoryModalOpen && (
        <CategoryModal
          businessId={businessId}
          placeholders={theme.placeholders}
          onClose={() => setIsCategoryModalOpen(false)}
          onCreated={(newCat) => {
            setCategories((prev) => [...prev, newCat])
            showNotification(`Categoría "${newCat.name}" creada`)
            setIsCategoryModalOpen(false)
          }}
        />
      )}

      {/* Modal: Quick Stock Adjustment */}
      {quickAdjustProduct && (
        <QuickStockModal
          product={quickAdjustProduct}
          onClose={() => setQuickAdjustProduct(null)}
          onApply={(delta, reason) => {
            handleApplyStockAdjustment(quickAdjustProduct, delta, reason)
          }}
        />
      )}

      {/* Modal: Bulk Excel / CSV Import */}
      {isImportModalOpen && (
        <BulkImportModal
          businessId={businessId}
          onClose={() => setIsImportModalOpen(false)}
          onSuccess={(summary) => {
            showNotification(summary)
            setIsImportModalOpen(false)
            // Reload page data by soft refreshing
            window.location.reload()
          }}
        />
      )}
    </div>
  )
}

// -------------------------------------------------------------
// Sub-component: Product Form Modal (Create & Edit)
// -------------------------------------------------------------
function ProductFormModal({
  product,
  existingProducts,
  categories,
  suppliers,
  businessId,
  placeholders,
  onClose,
  onSwitchToEdit,
  onSaved,
  onOpenNewCategory,
}: {
  product: ProductRecord | null
  existingProducts: ProductRecord[]
  categories: CategoryRecord[]
  suppliers: SupplierRecordOption[]
  businessId: string
  placeholders: BusinessTheme["placeholders"]
  onClose: () => void
  onSwitchToEdit: (existing: ProductRecord) => void
  onSaved: (product: ProductRecord, isNew: boolean) => void
  onOpenNewCategory: () => void
}) {
  const isEditing = Boolean(product)

  const [name, setName] = useState(product?.name || "")
  const [barcode, setBarcode] = useState(product?.barcode || "")
  const [categoryId, setCategoryId] = useState(product?.category_id || "")
  const [supplierId, setSupplierId] = useState(product?.supplier_id || "")
  const [saleUnit, setSaleUnit] = useState<"unit" | "kg">(
    product?.sale_unit === "kg" ? "kg" : "unit"
  )
  const [costPrice, setCostPrice] = useState(
    product?.cost_price != null ? String(product.cost_price) : "0"
  )
  const [salePrice, setSalePrice] = useState(
    product?.sale_price != null ? String(product.sale_price) : ""
  )
  const [wholesalePrice, setWholesalePrice] = useState(
    product?.wholesale_price != null ? product.wholesale_price.toString() : ""
  )
  const [wholesaleMinQty, setWholesaleMinQty] = useState(
    product?.wholesale_min_qty != null ? product.wholesale_min_qty.toString() : ""
  )
  const [packLabel, setPackLabel] = useState(product?.pack_label || "")
  const [showWholesaleSection, setShowWholesaleSection] = useState(
    Boolean(
      product?.wholesale_price != null ||
        product?.wholesale_min_qty != null ||
        product?.pack_label
    )
  )
  const [stock, setStock] = useState(
    product?.stock != null ? String(product.stock) : "0"
  )
  const [minStock, setMinStock] = useState(
    product?.min_stock != null ? String(product.min_stock) : "5"
  )
  const [imageUrl, setImageUrl] = useState(product?.image_url || "")

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Live duplicate check against active catalog
  const duplicateMatch = useMemo<{
    product: ProductRecord
    reason: "barcode" | "name"
  } | null>(() => {
    const normBarcodeKey = normalizeBarcodeKey(barcode)
    const normNameKey = normalizeProductNameKey(name)

    for (const item of existingProducts) {
      if (product && item.id === product.id) continue

      if (normBarcodeKey && item.barcode && barcodesMatch(item.barcode, barcode)) {
        return { product: item, reason: "barcode" }
      }

      if (normNameKey && normalizeProductNameKey(item.name) === normNameKey) {
        return { product: item, reason: "name" }
      }
    }

    return null
  }, [barcode, name, existingProducts, product])

  // Real-time Margin & Markup calculations
  const numCost = parseFloat(costPrice) || 0
  const numSale = parseFloat(salePrice) || 0
  const grossProfit = numSale - numCost
  const marginPct = numSale > 0 ? Math.round((grossProfit / numSale) * 100) : 0
  const markupPct = numCost > 0 ? Math.round((grossProfit / numCost) * 100) : 0

  const parsedWholesalePrice =
    wholesalePrice.trim() !== "" ? parseFloat(wholesalePrice) : null
  const parsedWholesaleMinQty =
    wholesaleMinQty.trim() !== "" ? parseFloat(wholesaleMinQty) : null
  const wholesalePackTotal =
    parsedWholesalePrice != null &&
    Number.isFinite(parsedWholesalePrice) &&
    parsedWholesalePrice >= 0 &&
    parsedWholesaleMinQty != null &&
    Number.isFinite(parsedWholesaleMinQty) &&
    parsedWholesaleMinQty > 0
      ? Math.round((parsedWholesalePrice * parsedWholesaleMinQty + Number.EPSILON) * 100) / 100
      : null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("El nombre del producto es obligatorio")
      return
    }
    if (duplicateMatch) {
      setError(
        duplicateMatch.reason === "barcode"
          ? `Ya existe "${duplicateMatch.product.name}" con este código de barras.`
          : `Ya existe un producto llamado "${duplicateMatch.product.name}".`
      )
      return
    }
    if (numSale <= 0) {
      setError("El precio de venta debe ser mayor a cero")
      return
    }
    if (
      parsedWholesalePrice != null &&
      (!Number.isFinite(parsedWholesalePrice) || parsedWholesalePrice < 0)
    ) {
      setError("El precio mayorista no puede ser negativo")
      return
    }
    if (
      parsedWholesaleMinQty != null &&
      (!Number.isFinite(parsedWholesaleMinQty) || parsedWholesaleMinQty <= 0)
    ) {
      setError("La cantidad mínima mayorista debe ser mayor a cero")
      return
    }
    if (parsedWholesaleMinQty != null && parsedWholesalePrice == null) {
      setError("Ingresá un precio mayorista para poder definir una cantidad mínima.")
      return
    }

    const parsedStock = stock.trim() === "" ? 0 : parseFloat(stock)
    const parsedMinStock = minStock.trim() === "" ? 5 : parseFloat(minStock)
    if (!Number.isFinite(parsedStock) || parsedStock < 0) {
      setError("El stock no puede ser negativo")
      return
    }
    if (!Number.isFinite(parsedMinStock) || parsedMinStock < 0) {
      setError("El stock mínimo no puede ser negativo")
      return
    }

    setLoading(true)
    setError(null)

    const trimmedPackLabel = packLabel.trim() || null

    const payload: ProductInput = {
      name: normalizeProductNameForDisplay(name),
      barcode: normalizeBarcodeForStorage(barcode),
      category_id: categoryId || null,
      supplier_id: supplierId || null,
      sale_unit: saleUnit,
      cost_price: numCost,
      sale_price: numSale,
      wholesale_price: parsedWholesalePrice,
      wholesale_min_qty: parsedWholesaleMinQty,
      pack_label: trimmedPackLabel,
      stock: parsedStock,
      min_stock: parsedMinStock,
      image_url: imageUrl.trim() || null,
      is_active: true,
    }

    try {
      if (isEditing && product) {
        const res = await updateProductAction(product.id, payload, businessId)
        if (res.error) {
          setError(res.error)
        } else {
          const savedRow = (res.data || {}) as Record<string, unknown>
          onSaved(
            {
              ...product,
              ...payload,
              name: savedRow.name ? String(savedRow.name) : payload.name,
              barcode:
                "barcode" in savedRow
                  ? savedRow.barcode
                    ? String(savedRow.barcode)
                    : null
                  : payload.barcode || null,
              category_id:
                "category_id" in savedRow
                  ? savedRow.category_id
                    ? String(savedRow.category_id)
                    : null
                  : payload.category_id || null,
              supplier_id:
                "supplier_id" in savedRow
                  ? savedRow.supplier_id
                    ? String(savedRow.supplier_id)
                    : null
                  : null,
              sale_unit: savedRow.sale_unit === "kg" ? "kg" : "unit",
              cost_price:
                savedRow.cost_price != null ? Number(savedRow.cost_price) : numCost,
              sale_price:
                savedRow.sale_price != null ? Number(savedRow.sale_price) : numSale,
              wholesale_price:
                savedRow.wholesale_price != null ? Number(savedRow.wholesale_price) : null,
              wholesale_min_qty:
                savedRow.wholesale_min_qty != null ? Number(savedRow.wholesale_min_qty) : null,
              pack_label: savedRow.pack_label ? String(savedRow.pack_label) : null,
              stock: savedRow.stock != null ? Number(savedRow.stock) : payload.stock,
              min_stock:
                savedRow.min_stock != null ? Number(savedRow.min_stock) : payload.min_stock,
              image_url:
                "image_url" in savedRow
                  ? savedRow.image_url
                    ? String(savedRow.image_url)
                    : null
                  : payload.image_url || null,
            },
            false
          )
        }
      } else {
        const res = await createProductAction(payload, businessId)
        if (res.error) {
          setError(res.error)
        } else if (res.data) {
          const savedRow = res.data as Record<string, unknown>
          onSaved(
            {
              id: String(savedRow.id),
              name: String(savedRow.name),
              barcode: savedRow.barcode ? String(savedRow.barcode) : null,
              category_id: savedRow.category_id ? String(savedRow.category_id) : null,
              supplier_id: savedRow.supplier_id ? String(savedRow.supplier_id) : null,
              sale_unit: savedRow.sale_unit === "kg" ? "kg" : "unit",
              cost_price: Number(savedRow.cost_price),
              sale_price: Number(savedRow.sale_price),
              wholesale_price:
                savedRow.wholesale_price != null ? Number(savedRow.wholesale_price) : null,
              wholesale_min_qty:
                savedRow.wholesale_min_qty != null ? Number(savedRow.wholesale_min_qty) : null,
              pack_label: savedRow.pack_label ? String(savedRow.pack_label) : null,
              stock: Number(savedRow.stock),
              min_stock: Number(savedRow.min_stock),
              image_url: savedRow.image_url ? String(savedRow.image_url) : null,
              is_active: Boolean(savedRow.is_active),
            },
            true
          )
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Ocurrió un error al guardar"
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  // Generate random barcode
  const handleGenerateBarcode = () => {
    const randomBarcode = "779" + Math.floor(1000000000 + Math.random() * 9000000000).toString()
    setBarcode(randomBarcode)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#1663A8]/10 border border-[#1663A8]/30 flex items-center justify-center text-[#1663A8]">
              <Package className="w-4 h-4" />
            </div>
            <h3 className="font-bold text-[#1E293B] text-base">
              {isEditing ? "Editar Producto" : "Nuevo Producto"}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-[#1E293B] p-1 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} onKeyDown={handleFormEnterNavigation} className="p-6 overflow-y-auto space-y-4 flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-700 text-xs font-medium">
              {error}
            </div>
          )}

          {duplicateMatch && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="space-y-0.5">
                <p className="font-bold">
                  {duplicateMatch.reason === "barcode"
                    ? "Este código de barras ya está cargado"
                    : "Ya existe un producto con este nombre"}
                </p>
                <p className="text-[11px] text-amber-800">
                  Producto: <strong>{duplicateMatch.product.name}</strong> • Stock actual:{" "}
                  <strong>
                    {duplicateMatch.product.stock}
                    {duplicateMatch.product.sale_unit === "kg" ? " kg" : " u."}
                  </strong>
                </p>
              </div>
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => onSwitchToEdit(duplicateMatch.product)}
                  className="px-3 py-1.5 rounded-lg bg-[#1663A8] hover:bg-[#12518A] text-white font-semibold text-[11px] shrink-0 transition-colors cursor-pointer"
                >
                  Editar existente
                </button>
              )}
            </div>
          )}

          {/* Product Name */}
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Nombre del Producto *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={placeholders.productName}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#1E293B] placeholder-neutral-500 focus:outline-none focus:border-[#1663A8]"
            />
          </div>

          {/* Barcode & Auto-generator */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-neutral-700">
                Código de Barras (EAN / UPC)
              </label>
              <button
                type="button"
                onClick={handleGenerateBarcode}
                className="text-[11px] text-[#1663A8] hover:underline flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" />
                Generar código aleatorio
              </button>
            </div>
            <div className="relative">
              <Barcode className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Escaneá con el lector o ingresá número..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm font-mono text-[#1E293B] placeholder-neutral-500 focus:outline-none focus:border-[#1663A8]"
              />
            </div>
          </div>

          {/* Category with Inline Add Button */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-neutral-700">Categoría</label>
              <button
                type="button"
                onClick={onOpenNewCategory}
                className="text-[11px] text-[#1663A8] hover:underline flex items-center gap-1"
              >
                + Crear categoría
              </button>
            </div>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-neutral-800 focus:outline-none focus:border-[#1663A8]"
            >
              <option value="">Sin Categoría (General)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Supplier Selector with Direct Link */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-neutral-700">Proveedor / Distribuidor</label>
              <Link
                href="/dashboard/suppliers"
                target="_blank"
                className="text-[11px] text-[#1663A8] hover:underline flex items-center gap-1"
              >
                <Truck className="w-3 h-3" />
                Gestionar proveedores
              </Link>
            </div>
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-neutral-800 focus:outline-none focus:border-[#1663A8]"
            >
              <option value="">Sin Proveedor Asignado</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          {/* Sale Unit Toggle: Unit vs Weighted (kg) */}
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              Forma de Venta
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSaleUnit("unit")}
                className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  saleUnit === "unit"
                    ? "bg-[#1663A8]/15 text-[#1E293B] border-[#1663A8] ring-1 ring-[#1663A8]"
                    : "bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100"
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>Por Unidad</span>
              </button>
              <button
                type="button"
                onClick={() => setSaleUnit("kg")}
                className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  saleUnit === "kg"
                    ? "bg-[#1663A8]/15 text-[#1E293B] border-[#1663A8] ring-1 ring-[#1663A8]"
                    : "bg-neutral-50 text-neutral-600 border-neutral-200 hover:bg-neutral-100"
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Por Peso (kg)</span>
              </button>
            </div>
          </div>

          {/* Pricing Row: Cost & Sale Price */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {saleUnit === "kg" ? "Precio de Costo ($ / kg)" : "Precio de Costo ($)"}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm font-mono text-[#1E293B] placeholder-neutral-500 focus:outline-none focus:border-[#1663A8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {saleUnit === "kg" ? "Precio de Venta ($ / kg) *" : "Precio de Venta ($) *"}
              </label>
              <input
                type="number"
                step="any"
                min="0.01"
                required
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm font-mono font-bold text-[#1663A8] placeholder-neutral-500 focus:outline-none focus:border-[#1663A8]"
              />
            </div>
          </div>

          {/* Profit Margin live calculator widget */}
          <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between text-xs">
            <div>
              <p className="text-neutral-400">Margen comercial bruto</p>
              <p
                className={`font-bold text-sm ${
                  marginPct >= 35
                    ? "text-emerald-400"
                    : marginPct > 0
                    ? "text-[#1663A8]"
                    : "text-neutral-400"
                }`}
              >
                {marginPct}% de margen ({markupPct}% markup)
              </p>
            </div>
            <div className="text-right">
              <p className="text-neutral-400">
                {saleUnit === "kg" ? "Ganancia neta / kg" : "Ganancia neta / unidad"}
              </p>
              <p className="font-bold font-mono text-sm text-[#1E293B]">
                ${grossProfit > 0 ? grossProfit.toLocaleString("es-AR") : "0.00"}
              </p>
            </div>
          </div>

          {/* Optional Wholesale / Pack Pricing Section */}
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowWholesaleSection((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-neutral-100/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Boxes className="w-3.5 h-3.5 text-indigo-600" />
                <span className="text-xs font-semibold text-[#1E293B]">
                  Precio mayorista / Bulto (opcional)
                </span>
                {parsedWholesalePrice != null && Number.isFinite(parsedWholesalePrice) && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                    ${parsedWholesalePrice.toLocaleString("es-AR")}
                  </span>
                )}
              </div>
              <ChevronDown
                className={`w-4 h-4 text-neutral-400 transition-transform ${
                  showWholesaleSection ? "rotate-180" : ""
                }`}
              />
            </button>

            {showWholesaleSection && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-neutral-200/80 space-y-3 bg-white">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      {saleUnit === "kg"
                        ? "Precio Mayorista ($ / kg)"
                        : "Precio Mayorista ($)"}
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={wholesalePrice}
                      onChange={(e) => setWholesalePrice(e.target.value)}
                      placeholder="Ej: 400"
                      className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm font-mono text-[#1E293B] placeholder-neutral-400 focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Mínimo mayorista / Unidades por pack
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.001"
                      value={wholesaleMinQty}
                      onChange={(e) => setWholesaleMinQty(e.target.value)}
                      placeholder="Ej: 10"
                      className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm font-mono text-[#1E293B] placeholder-neutral-400 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Nombre de presentación
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={packLabel}
                    onChange={(e) => setPackLabel(e.target.value)}
                    placeholder="Ej: Pack, Caja, Display, Bulto"
                    className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#1E293B] placeholder-neutral-400 focus:outline-none focus:border-indigo-500"
                  />
                </div>

                {wholesalePackTotal != null && parsedWholesalePrice != null && parsedWholesaleMinQty != null && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold">
                    <span>
                      1 {formatPackLabel(packLabel)} (x{parsedWholesaleMinQty}) = $
                      {wholesalePackTotal.toLocaleString("es-AR")} ($
                      {parsedWholesalePrice.toLocaleString("es-AR")}{" "}
                      {saleUnit === "kg" ? "/ kg" : "c/u"})
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Stock & Minimum Stock */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {saleUnit === "kg" ? "Stock Inicial (kg)" : "Stock Inicial"}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm font-mono text-[#1E293B] focus:outline-none focus:border-[#1663A8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                {saleUnit === "kg" ? "Stock Mínimo (kg)" : "Stock Mínimo (Alerta)"}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm font-mono text-[#1E293B] focus:outline-none focus:border-[#1663A8]"
              />
            </div>
          </div>

          {/* Image URL */}
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              URL de Imagen (Opcional)
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://ejemplo.com/foto-producto.jpg"
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#1E293B] placeholder-neutral-500 focus:outline-none focus:border-[#1663A8]"
            />
          </div>

          {/* Submit Buttons */}
          <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-neutral-200 text-neutral-400 hover:text-[#1E293B] text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || Boolean(duplicateMatch)}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-bold text-sm shadow-md shadow-[#1663A8]/20 disabled:opacity-50 flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
            >
              {loading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4 stroke-[3]" />
              )}
              <span>{isEditing ? "Guardar Cambios" : "Crear Producto"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// -------------------------------------------------------------
// Sub-component: New Category Modal
// -------------------------------------------------------------
function CategoryModal({
  businessId,
  placeholders,
  onClose,
  onCreated,
}: {
  businessId: string
  placeholders: BusinessTheme["placeholders"]
  onClose: () => void
  onCreated: (cat: CategoryRecord) => void
}) {
  const [name, setName] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    setLoading(true)
    setError(null)

    const res = await createCategoryAction(name.trim(), businessId)
    setLoading(false)

    if (res.error) {
      setError(res.error)
    } else {
      onCreated(res.data)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white border border-neutral-200 shadow-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#1663A8]" />
            <h3 className="font-bold text-[#1E293B] text-sm">Nueva Categoría</h3>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-[#1E293B]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} onKeyDown={handleFormEnterNavigation} className="space-y-3">
          {error && (
            <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-400 text-xs">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Nombre de la categoría
            </label>
            <input
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={placeholders.categoryName}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm text-[#1E293B] placeholder-neutral-500 focus:outline-none focus:border-[#1663A8]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-neutral-200 text-xs text-neutral-400 hover:text-[#1E293B]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="px-4 py-1.5 rounded-xl bg-[#1663A8] hover:bg-[#12518A] text-white font-bold text-xs disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1663A8] focus-visible:ring-offset-2"
            >
              {loading ? "Creando..." : "Crear"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// -------------------------------------------------------------
// Sub-component: Quick Stock Modal
// -------------------------------------------------------------
function QuickStockModal({
  product,
  onClose,
  onApply,
}: {
  product: ProductRecord
  onClose: () => void
  onApply: (delta: number, reason: string) => void
}) {
  const [delta, setDelta] = useState<string>("1")
  const [reason, setReason] = useState<string>("intake")

  const handleQuickAdd = (amount: number) => {
    setDelta(amount.toString())
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const num = parseFloat(delta)
    if (!num || num === 0) return
    onApply(num, reason)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white border border-neutral-200 shadow-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-bold text-[#1E293B] text-sm">Ajuste de Stock</h3>
            <p className="text-xs text-neutral-400 truncate max-w-[240px]">
              {product.name}
            </p>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-[#1E293B]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 mb-4 flex items-center justify-between text-xs">
          <span className="text-neutral-400">Stock Actual:</span>
          <span className="font-bold font-mono text-[#1E293B] text-sm">
            {product.stock} unidades
          </span>
        </div>

        <form onSubmit={handleSubmit} onKeyDown={handleFormEnterNavigation} className="space-y-4">
          {/* Quick Preset Buttons */}
          <div>
            <p className="text-xs text-neutral-400 mb-2">Ingreso rápido:</p>
            <div className="grid grid-cols-4 gap-1.5">
              {[+1, +5, +10, +25].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    handleQuickAdd(amt)
                    setReason("intake")
                  }}
                  className="py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-mono font-bold text-neutral-700 transition-colors"
                >
                  +{amt}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1.5 mt-1.5">
              {[-1, -2, -5, -10].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    handleQuickAdd(amt)
                    setReason("shrinkage")
                  }}
                  className="py-1 rounded-lg bg-red-50 hover:bg-red-100 text-xs font-mono font-bold text-red-600 border border-red-200 transition-colors"
                >
                  {amt}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Delta Input */}
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Ajuste (número positivo para sumar, negativo para restar)
            </label>
            <input
              type="number"
              step="any"
              required
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-sm font-mono text-[#1E293B] focus:outline-none focus:border-[#1663A8]"
            />
          </div>

          {/* Reason */}
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Motivo
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-800 focus:outline-none focus:border-[#1663A8]"
            >
              <option value="intake">Ingreso de mercadería / Compra</option>
              <option value="shrinkage">Merma / Producto roto / Vencido</option>
              <option value="audit_correction">Corrección por inventario físico</option>
              <option value="manual_adjustment">Ajuste manual</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-neutral-200 text-xs text-neutral-400 hover:text-[#1E293B]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-xl bg-[#1663A8] hover:bg-[#12518A] text-white font-bold text-xs shadow-md shadow-[#1663A8]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1663A8] focus-visible:ring-offset-2"
            >
              Aplicar Ajuste
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// -------------------------------------------------------------
// Sub-component: Bulk Excel / CSV Import Modal
// -------------------------------------------------------------
function BulkImportModal({
  businessId,
  onClose,
  onSuccess,
}: {
  businessId: string
  onClose: () => void
  onSuccess: (summary: string) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [parsedRows, setParsedRows] = useState<SpreadsheetProductRow[]>([])
  const [parsingError, setParsingError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const normalizeHeaderKey = (key: string): string =>
    key
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")

  const getRowField = (
    normalizedRow: Map<string, unknown>,
    aliases: string[]
  ): unknown => {
    for (const alias of aliases) {
      const val = normalizedRow.get(alias)
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        return val
      }
    }
    return undefined
  }

  const parseSpreadsheetNumber = (value: unknown): number | null => {
    if (value === undefined || value === null) return null
    if (typeof value === "number") {
      return Number.isFinite(value) ? value : NaN
    }
    const raw = String(value).trim()
    if (!raw) return null

    let cleaned = raw
      .replace(/ARS/gi, "")
      .replace(/\$/g, "")
      .replace(/\s+/g, "")

    if (!cleaned) return null

    const lastDot = cleaned.lastIndexOf(".")
    const lastComma = cleaned.lastIndexOf(",")

    if (lastDot !== -1 && lastComma !== -1) {
      if (lastComma > lastDot) {
        // LATAM format: "1.500,50" -> "1500.50"
        cleaned = cleaned.replace(/\./g, "").replace(",", ".")
      } else {
        // US format: "1,500.50" -> "1500.50"
        cleaned = cleaned.replace(/,/g, "")
      }
    } else if (lastComma !== -1) {
      cleaned = cleaned.replace(",", ".")
    } else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      // Thousands-grouped integer with dot separator: "1.500" -> "1500"
      cleaned = cleaned.replace(/\./g, "")
    }

    const parsed = Number(cleaned)
    return Number.isFinite(parsed) ? parsed : NaN
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0]
    if (!uploadedFile) return

    setFile(uploadedFile)
    setParsingError(null)
    setParsedRows([])

    try {
      const rawJson = await readSpreadsheetFile(uploadedFile)

      if (rawJson.length === 0) {
        setParsingError("El archivo no contiene filas con datos.")
        return
      }

      const rows: SpreadsheetProductRow[] = []
      const rowErrors: string[] = []

      rawJson.forEach((rawRow, idx) => {
        const excelRowNum = idx + 2
        const normalizedRow = new Map<string, unknown>()
        for (const [k, v] of Object.entries(rawRow)) {
          const normKey = normalizeHeaderKey(k)
          if (normKey && !normalizedRow.has(normKey)) {
            normalizedRow.set(normKey, v)
          }
        }

        const rawName = getRowField(normalizedRow, ["nombre", "producto", "name"])
        const name = normalizeProductNameForDisplay(
          rawName != null ? String(rawName) : ""
        )
        if (!name) return

        const rawBarcode = getRowField(normalizedRow, [
          "codigodebarras",
          "codigobarras",
          "codigo",
          "barcode",
          "ean",
        ])
        const barcode = normalizeBarcodeForStorage(
          rawBarcode != null ? String(rawBarcode) : null
        )

        const rawCategory = getRowField(normalizedRow, [
          "categoria",
          "category",
          "rubro",
        ])
        const category = rawCategory != null ? String(rawCategory).trim() : null

        const rawCost = parseSpreadsheetNumber(
          getRowField(normalizedRow, ["preciocosto", "costo", "costprice"])
        )
        const rawSale = parseSpreadsheetNumber(
          getRowField(normalizedRow, ["precioventa", "venta", "precio", "saleprice"])
        )
        const rawStock = parseSpreadsheetNumber(
          getRowField(normalizedRow, ["stock", "existencia", "cantidad"])
        )
        const rawMinStock = parseSpreadsheetNumber(
          getRowField(normalizedRow, ["stockminimo", "minstock"])
        )

        const cost_price = rawCost != null && !Number.isNaN(rawCost) ? Math.max(0, rawCost) : 0
        const sale_price = rawSale != null && !Number.isNaN(rawSale) ? Math.max(0, rawSale) : 0
        const stock = rawStock != null && !Number.isNaN(rawStock) ? Math.max(0, rawStock) : 0
        const min_stock =
          rawMinStock != null && !Number.isNaN(rawMinStock) ? Math.max(0, rawMinStock) : 5

        // Optional wholesale fields
        const rawWholesalePrice = getRowField(normalizedRow, [
          "preciomayorista",
          "mayorista",
          "wholesaleprice",
        ])
        const rawWholesaleMinQty = getRowField(normalizedRow, [
          "minimomayorista",
          "minmayorista",
          "wholesaleminqty",
          "cantidadminima",
          "cantidadminimamayorista",
          "cantminmayorista",
        ])
        const rawPackLabel = getRowField(normalizedRow, [
          "presentacion",
          "pack",
          "packlabel",
          "etiquetapack",
          "formato",
        ])

        const wholesale_price = parseSpreadsheetNumber(rawWholesalePrice)
        const wholesale_min_qty = parseSpreadsheetNumber(rawWholesaleMinQty)
        const pack_label =
          rawPackLabel != null && String(rawPackLabel).trim() !== ""
            ? String(rawPackLabel).trim()
            : null

        if (
          wholesale_price !== null &&
          (Number.isNaN(wholesale_price) || wholesale_price < 0)
        ) {
          rowErrors.push(
            `Fila ${excelRowNum} ("${name}"): Precio Mayorista inválido.`
          )
        }

        if (
          wholesale_min_qty !== null &&
          (Number.isNaN(wholesale_min_qty) || wholesale_min_qty <= 0)
        ) {
          rowErrors.push(
            `Fila ${excelRowNum} ("${name}"): Mínimo Mayorista debe ser un número mayor a 0.`
          )
        }

        if (wholesale_min_qty !== null && wholesale_price === null) {
          rowErrors.push(
            `Fila ${excelRowNum} ("${name}"): si definís Mínimo Mayorista, también tenés que indicar Precio Mayorista.`
          )
        }

        if (pack_label && pack_label.length > 32) {
          rowErrors.push(
            `Fila ${excelRowNum} ("${name}"): Presentación supera el máximo de 32 caracteres.`
          )
        }

        rows.push({
          name,
          barcode,
          category,
          cost_price,
          sale_price,
          wholesale_price:
            wholesale_price !== null && !Number.isNaN(wholesale_price)
              ? wholesale_price
              : null,
          wholesale_min_qty:
            wholesale_min_qty !== null && !Number.isNaN(wholesale_min_qty)
              ? wholesale_min_qty
              : null,
          pack_label,
          stock,
          min_stock,
        })
      })

      if (rowErrors.length > 0) {
        const previewErrors = rowErrors.slice(0, 4).join(" ")
        const extra =
          rowErrors.length > 4 ? ` (+${rowErrors.length - 4} errores más)` : ""
        setParsingError(`${previewErrors}${extra}`)
        setParsedRows([])
        return
      }

      if (rows.length === 0) {
        setParsingError(
          "No se encontraron productos válidos con la columna 'Nombre'."
        )
      } else {
        setParsedRows(rows)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error al leer el archivo"
      setParsingError("Error al leer el archivo: " + msg)
    }
  }

  const handleImportSubmit = async () => {
    if (parsedRows.length === 0) return

    setLoading(true)
    setParsingError(null)

    try {
      const res = await importProductsAction(businessId, parsedRows)
      if (res.error) {
        setParsingError(res.error)
      } else {
        const stats = res.data as {
          inserted?: number
          updated?: number
          categories_created?: number
        } | null
        const msg = `Importación completada: ${stats?.inserted || 0} nuevos productos creados, ${
          stats?.updated || 0
        } actualizados, ${stats?.categories_created || 0} nuevas categorías.`
        onSuccess(msg)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error al procesar la importación"
      setParsingError(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between pb-4 border-b border-neutral-200">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#1663A8]" />
            <h3 className="font-bold text-[#1E293B] text-base">
              Importación Masiva de Productos (Excel / CSV)
            </h3>
          </div>
          <button onClick={onClose} className="text-neutral-400 hover:text-[#1E293B]">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-4 space-y-4 overflow-y-auto flex-1">
          {parsingError && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs">
              {parsingError}
            </div>
          )}

          {/* Dropzone */}
          <div className="border-2 border-dashed border-neutral-200 rounded-2xl p-6 text-center hover:border-[#1663A8]/50 transition-colors bg-neutral-50">
            <Upload className="w-8 h-8 text-neutral-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-[#1E293B]">
              {file ? file.name : "Seleccioná un archivo .xlsx o .csv"}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              Columnas admitidas: Nombre, CodigoDeBarras, Categoria, PrecioCosto,
              PrecioVenta, Stock, StockMinimo — y opcionales: Precio Mayorista,
              Minimo Mayorista, Presentacion
            </p>
            <label className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-neutral-300 text-xs font-semibold text-neutral-800 hover:text-[#1E293B] hover:border-neutral-600 cursor-pointer transition-all">
              <span>Examinar archivo</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          {/* Preview Table */}
          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-neutral-700">
                  Previsualización ({parsedRows.length} productos detectados)
                </p>
                <span className="text-[11px] text-[#1663A8]">
                  Categorías nuevas se crearán automáticamente
                </span>
              </div>
              <div className="border border-neutral-200 rounded-xl overflow-hidden max-h-48 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-neutral-50 text-neutral-400 sticky top-0 border-b border-neutral-200">
                    <tr>
                      <th className="p-2">Nombre</th>
                      <th className="p-2">Código</th>
                      <th className="p-2">Categoría</th>
                      <th className="p-2 text-right">Costo</th>
                      <th className="p-2 text-right">Venta</th>
                      <th className="p-2 text-right">Mayorista</th>
                      <th className="p-2 text-center">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800 text-neutral-700">
                    {parsedRows.slice(0, 10).map((row, idx) => (
                      <tr key={idx} className="hover:bg-neutral-100/30">
                        <td className="p-2 font-medium text-[#1E293B]">{row.name}</td>
                        <td className="p-2 font-mono text-neutral-400">
                          {row.barcode || "-"}
                        </td>
                        <td className="p-2">{row.category || "-"}</td>
                        <td className="p-2 text-right font-mono">
                          ${row.cost_price}
                        </td>
                        <td className="p-2 text-right font-mono font-bold text-[#1663A8]">
                          ${row.sale_price}
                        </td>
                        <td className="p-2 text-right font-mono text-indigo-700">
                          {row.wholesale_price != null ? (
                            <div className="inline-flex flex-col items-end">
                              <span className="font-semibold">
                                ${row.wholesale_price}
                              </span>
                              {(row.wholesale_min_qty != null || row.pack_label) && (
                                <span className="text-[10px] text-indigo-500 font-sans">
                                  {row.wholesale_min_qty != null
                                    ? `x${row.wholesale_min_qty}`
                                    : ""}
                                  {row.wholesale_min_qty != null && row.pack_label
                                    ? " · "
                                    : ""}
                                  {row.pack_label || ""}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-neutral-300">-</span>
                          )}
                        </td>
                        <td className="p-2 text-center font-mono">{row.stock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsedRows.length > 10 && (
                <p className="text-[11px] text-neutral-500 italic text-right">
                  ... y {parsedRows.length - 10} filas más.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-neutral-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-neutral-200 text-xs text-neutral-400 hover:text-[#1E293B]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={loading || parsedRows.length === 0}
            onClick={handleImportSubmit}
            className="px-5 py-2 rounded-xl bg-[#1663A8] hover:bg-[#12518A] text-white font-bold text-xs shadow-md shadow-[#1663A8]/20 disabled:opacity-50 flex items-center gap-1.5"
          >
            {loading ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            )}
            <span>Confirmar e Importar ({parsedRows.length})</span>
          </button>
        </div>
      </div>
    </div>
  )
}
