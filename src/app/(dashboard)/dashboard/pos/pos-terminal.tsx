"use client"

import React, { useState, useRef, useEffect, useTransition } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"
import { processSaleAction, CartItemPayload } from "./actions"

const CameraScannerModal = dynamic(
  () =>
    import("@/components/pos/camera-scanner-modal").then(
      (m) => m.CameraScannerModal
    ),
  { ssr: false }
)
import {
  Barcode,
  Camera,
  Search,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Banknote,
  QrCode,
  Printer,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ShoppingBag,
  Percent,
  X,
  Loader2,
  Wallet,
  Users,
  MessageSquare,
  Clock,
  UtensilsCrossed,
  Scale,
  Boxes,
} from "lucide-react"
import { getBusinessTheme } from "@/lib/theme/business-theme"
import {
  resolveEffectiveUnitPrice,
  formatPackLabel,
} from "@/lib/utils/wholesale-pricing"

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function roundQuantity(value: number): number {
  return Number(value.toFixed(3))
}

function formatWeightedQuantity(qtyKg: number): string {
  if (qtyKg < 1) {
    return `${Math.round(qtyKg * 1000)} g`
  }
  return `${qtyKg.toLocaleString("es-AR", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  })} kg`
}

function formatStockShort(qty: number, isWeighted: boolean): string {
  const rounded = roundQuantity(qty)
  if (isWeighted) {
    return `${rounded.toLocaleString("es-AR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    })} kg`
  }
  return `${rounded} u.`
}

function formatStockProjected(qty: number, isWeighted: boolean): string {
  const rounded = roundQuantity(qty)
  if (isWeighted) {
    return `${rounded.toLocaleString("es-AR", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    })} kg`
  }
  return String(rounded)
}

export interface ProductItem {
  id: string
  name: string
  barcode: string | null
  sale_price: number
  cost_price: number
  wholesale_price?: number | null
  wholesale_min_qty?: number | null
  pack_label?: string | null
  stock: number
  category_id: string | null
  category_name?: string
  sale_unit?: "unit" | "kg"
}

export interface CategoryItem {
  id: string
  name: string
}

export interface CustomerPosItem {
  id: string
  name: string
  phone: string
  dni_cuil: string
  current_debt: number
  credit_limit: number
}

interface CartItem extends CartItemPayload {
  sale_price: number
  wholesale_price?: number | null
  wholesale_min_qty?: number | null
  pack_label?: string | null
  isWholesaleApplied?: boolean
  maxStock: number
  sale_unit?: "unit" | "kg"
}

interface PosTerminalProps {
  businessId: string
  businessName: string
  currency: string
  industry?: string
  initialProducts: ProductItem[]
  categories: CategoryItem[]
  initialCustomers?: CustomerPosItem[]
}

export function PosTerminal({
  businessId,
  businessName,
  currency,
  industry,
  initialProducts,
  categories,
  initialCustomers = [],
}: PosTerminalProps) {
  const theme = getBusinessTheme(industry)
  const [products, setProducts] = useState<ProductItem[]>(initialProducts)
  const [customerList, setCustomerList] = useState<CustomerPosItem[]>(initialCustomers)
  const [cart, setCart] = useState<CartItem[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedCategory, setSelectedCategory] = useState<string>("all")
  const [barcodeInput, setBarcodeInput] = useState("")
  const [barcodeAlert, setBarcodeAlert] = useState<string | null>(null)
  const [stockWarning, setStockWarning] = useState<string | null>(null)
  const [isCameraScannerOpen, setIsCameraScannerOpen] = useState(false)
  const cartRef = useRef<CartItem[]>(cart)
  cartRef.current = cart

  // Wholesale pricing mode
  const [isWholesaleMode, setIsWholesaleMode] = useState(false)
  const hasWholesaleCatalog = products.some((p) => p.wholesale_price != null)

  // Discounts
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage")
  const [discountValue, setDiscountValue] = useState<number>(0)
  const [showDiscountModal, setShowDiscountModal] = useState(false)

  // Weighted product scale modal
  const [weightModalProduct, setWeightModalProduct] = useState<ProductItem | null>(null)
  const [weightMode, setWeightMode] = useState<"amount" | "weight">("amount")
  const [weightInputValue, setWeightInputValue] = useState<string>("")
  const [weightUnit, setWeightUnit] = useState<"g" | "kg">("g")
  const [weightModalError, setWeightModalError] = useState<string | null>(null)
  const weightInputRef = useRef<HTMLInputElement>(null)

  // Checkout modal
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "transfer" | "debit_card" | "credit_card" | "credit">("cash")
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("")
  const [customerSearchQuery, setCustomerSearchQuery] = useState<string>("")
  const [amountTendered, setAmountTendered] = useState<number>(0)
  const [deliveryStatus, setDeliveryStatus] = useState<"pending" | "delivered">(
    theme.vertical === "food" ? "pending" : "delivered"
  )
  const [isPending, startTransition] = useTransition()
  const [checkoutError, setCheckoutError] = useState<string | null>(null)

  // Receipt modal
  const [completedSale, setCompletedSale] = useState<{
    saleId: string
    total: number
    changeDue: number
    items: CartItem[]
    paymentMethod: string
    deliveryStatus?: "pending" | "delivered"
    customerName?: string
    customerPhone?: string
    newDebt?: number
    timestamp: string
  } | null>(null)

  const barcodeInputRef = useRef<HTMLInputElement>(null)

  // Filter customers for credit / fiado search
  const filteredCustomers = customerList.filter((c) => {
    const q = customerSearchQuery.toLowerCase().trim()
    if (!q) return true
    return (
      c.name.toLowerCase().includes(q) ||
      (c.phone && c.phone.toLowerCase().includes(q)) ||
      (c.dni_cuil && c.dni_cuil.toLowerCase().includes(q))
    )
  })

  // Filter products by search and category
  const filteredProducts = products.filter((p) => {
    const matchesCategory =
      selectedCategory === "all" || p.category_id === selectedCategory
    const query = searchQuery.toLowerCase().trim()
    const matchesSearch =
      query === "" ||
      p.name.toLowerCase().includes(query) ||
      (p.barcode && p.barcode.toLowerCase().includes(query))

    return matchesCategory && matchesSearch
  })

  // Auto-focus scale modal input whenever modal opens or mode/unit changes
  useEffect(() => {
    if (!weightModalProduct) return
    const timer = setTimeout(() => {
      weightInputRef.current?.focus()
    }, 0)
    return () => clearTimeout(timer)
  }, [weightModalProduct, weightMode, weightUnit])

  const openWeightModal = (product: ProductItem) => {
    setWeightModalProduct(product)
    setWeightMode("amount")
    setWeightInputValue("")
    setWeightUnit("g")
    setWeightModalError(null)
  }

  const handleCatalogProductClick = (product: ProductItem) => {
    if (product.sale_unit === "kg") {
      openWeightModal(product)
      return
    }
    addToCart(product)
  }

  // Cart operations
  const buildStockWarningMessage = (
    productName: string,
    availableStock: number,
    nextQty: number,
    isWeighted: boolean
  ): string => {
    const projected = roundQuantity(availableStock - nextQty)
    if (availableStock <= 0) {
      return `"${productName}" no tiene stock disponible (${formatStockShort(availableStock, isWeighted)}). Quedará en ${formatStockProjected(projected, isWeighted)} al cobrar — podés continuar igual.`
    }
    return `"${productName}" supera el stock disponible (${formatStockShort(availableStock, isWeighted)}). Quedará en ${formatStockProjected(projected, isWeighted)} al cobrar — podés continuar igual.`
  }

  const addToCart = (product: ProductItem, quantityToAdd = 1) => {
    const safeQty = roundQuantity(quantityToAdd)
    if (!Number.isFinite(safeQty) || safeQty <= 0) return

    const existing = cartRef.current.find((item) => item.product_id === product.id)
    const nextQty = roundQuantity((existing?.quantity ?? 0) + safeQty)
    const availableStock = Number(product.stock)
    const isWeighted = product.sale_unit === "kg"

    setCart((prev) => {
      const prevExisting = prev.find((item) => item.product_id === product.id)
      if (prevExisting) {
        return prev.map((item) =>
          item.product_id === product.id
            ? {
                ...item,
                quantity: roundQuantity(item.quantity + safeQty),
                maxStock: availableStock,
              }
            : item
        )
      }
      return [
        ...prev,
        {
          product_id: product.id,
          product_name: product.name,
          barcode: product.barcode,
          sale_price: Number(product.sale_price),
          wholesale_price: product.wholesale_price ?? null,
          wholesale_min_qty: product.wholesale_min_qty ?? null,
          pack_label: product.pack_label ?? null,
          unit_price: Number(product.sale_price),
          unit_cost: Number(product.cost_price),
          quantity: safeQty,
          maxStock: availableStock,
          sale_unit: isWeighted ? "kg" : "unit",
        },
      ]
    })
    setBarcodeAlert(null)

    if (availableStock <= 0 || nextQty > availableStock) {
      setStockWarning(
        buildStockWarningMessage(product.name, availableStock, nextQty, isWeighted)
      )
    }
  }

  const updateQuantity = (productId: string, delta: number) => {
    const target = cartRef.current.find((item) => item.product_id === productId)
    if (target && delta > 0) {
      const nextQty = roundQuantity(target.quantity + delta)
      const liveProduct = products.find((p) => p.id === productId)
      const availableStock = liveProduct ? Number(liveProduct.stock) : target.maxStock
      const isWeighted = target.sale_unit === "kg"
      if (availableStock <= 0 || nextQty > availableStock) {
        setStockWarning(
          buildStockWarningMessage(target.product_name, availableStock, nextQty, isWeighted)
        )
      }
    }

    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product_id === productId) {
            const newQty = roundQuantity(item.quantity + delta)
            return newQty > 0 ? { ...item, quantity: newQty } : null
          }
          return item
        })
        .filter(Boolean) as CartItem[]
    )
  }

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product_id !== productId))
  }

  const clearCart = () => {
    setCart([])
    setIsWholesaleMode(false)
    setDiscountValue(0)
    setBarcodeAlert(null)
    setStockWarning(null)
    setCheckoutError(null)
  }

  // Web Audio synthesizer beep for barcode scan feedback
  const playBeepSound = (success: boolean) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext
      if (!AudioCtx) return
      const ctx = new AudioCtx()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = "sine"
      osc.frequency.setValueAtTime(success ? 880 : 300, ctx.currentTime)
      gain.gain.setValueAtTime(0.12, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.1)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime + 0.1)
    } catch {
      // Audio autoplay policy fallback
    }
  }

  // Unified barcode processor (used by USB pistol, Camera scanner, and Manual enter)
  // Supports optional multiplier prefix: "3*7791290..." or "0.5*1234"
  const processBarcode = (code: string): boolean => {
    const trimmed = code.trim()
    if (!trimmed) return false

    let quantity = 1
    let hasMultiplier = false
    let lookupCode = trimmed

    const multiplierMatch = trimmed.match(/^(\d+(?:[.,]\d+)?)\s*\*\s*(.+)$/)
    if (multiplierMatch) {
      const parsedQty = parseFloat(multiplierMatch[1].replace(",", "."))
      if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
        setBarcodeAlert("La cantidad del multiplicador debe ser mayor a 0.")
        setBarcodeInput("")
        playBeepSound(false)
        return false
      }
      quantity = roundQuantity(parsedQty)
      hasMultiplier = true
      lookupCode = multiplierMatch[2].trim()
    }

    if (!lookupCode) return false

    // Match exact barcode or barcode stripping leading zeroes (common in EAN/UPC barcodes)
    const cleanScanned = lookupCode.replace(/^0+/, "")
    const matched = products.find(
      (p) =>
        p.barcode === lookupCode ||
        (p.barcode && p.barcode.replace(/^0+/, "") === cleanScanned)
    )

    if (matched) {
      if (matched.sale_unit === "kg" && !hasMultiplier) {
        openWeightModal(matched)
        setBarcodeInput("")
        setBarcodeAlert(null)
        playBeepSound(true)
        return true
      }
      addToCart(matched, quantity)
      setBarcodeInput("")
      setBarcodeAlert(null)
      playBeepSound(true)
      return true
    } else {
      setBarcodeAlert(`No se encontró ningún producto con el código: ${lookupCode}`)
      setBarcodeInput("")
      playBeepSound(false)
      return false
    }
  }

  // Global keydown listener for USB & Bluetooth barcode scanners (works when focus is outside inputs)
  useEffect(() => {
    let buffer = ""
    let lastKeyTime = 0

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Do not intercept if user is typing in any input (including barcodeInputRef, so "3*" + USB scan submits via form)
      const target = e.target as HTMLElement | null
      const isAnyInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)

      if (isAnyInput) return

      const now = Date.now()

      if (e.key === "Enter") {
        if (buffer.length >= 3) {
          e.preventDefault()
          const scannedCode = buffer.trim()
          buffer = ""
          processBarcode(scannedCode)
        } else {
          buffer = ""
        }
        return
      }

      // Barcode guns send rapid character bursts (< 80ms between keystrokes)
      if (e.key.length === 1) {
        if (now - lastKeyTime > 120) {
          buffer = "" // Reset if slow human typing
        }
        buffer += e.key
        lastKeyTime = now
      }
    }

    window.addEventListener("keydown", handleGlobalKeyDown)
    return () => window.removeEventListener("keydown", handleGlobalKeyDown)
  }, [products])

  // Handle USB barcode scanner Enter key
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    processBarcode(barcodeInput)
  }

  // Resolve effective unit prices dynamically and keep maxStock synced with live catalog
  const productsById = new Map(products.map((p) => [p.id, p]))
  const resolvedCart = cart.map((item) => {
    const liveProduct = productsById.get(item.product_id)
    const syncedMaxStock = liveProduct ? Number(liveProduct.stock) : item.maxStock
    const { unitPrice, isWholesaleApplied } = resolveEffectiveUnitPrice(
      {
        sale_price: item.sale_price,
        wholesale_price: item.wholesale_price,
        wholesale_min_qty: item.wholesale_min_qty,
      },
      item.quantity,
      isWholesaleMode
    )
    return {
      ...item,
      maxStock: syncedMaxStock,
      unit_price: unitPrice,
      isWholesaleApplied,
    }
  })

  const overStockItems = resolvedCart.filter(
    (item) => item.quantity > item.maxStock || item.maxStock <= 0
  )

  // Clear immediate stock warning automatically once no cart items exceed stock
  useEffect(() => {
    if (overStockItems.length === 0 && stockWarning !== null) {
      setStockWarning(null)
    }
  }, [overStockItems.length, stockWarning])

  // Financial calculations
  const subtotal = roundCurrency(
    resolvedCart.reduce((acc, item) => acc + roundCurrency(item.quantity * item.unit_price), 0)
  )
  const discountAmount = roundCurrency(
    discountType === "percentage"
      ? (subtotal * Math.min(100, Math.max(0, discountValue))) / 100
      : Math.min(subtotal, Math.max(0, discountValue))
  )

  const total = roundCurrency(Math.max(0, subtotal - discountAmount))
  const changeDue =
    paymentMethod === "cash" ? roundCurrency(Math.max(0, amountTendered - total)) : 0

  // Scale modal live calculations
  const parsedWeightInput = parseFloat(weightInputValue.replace(",", "."))
  const existingWeightCartQty = weightModalProduct
    ? cart.find((item) => item.product_id === weightModalProduct.id)?.quantity ?? 0
    : 0

  const scalePricing = (() => {
    if (!weightModalProduct) {
      return { unitPrice: 0, isWholesaleApplied: false }
    }
    const validInput = Number.isFinite(parsedWeightInput) && parsedWeightInput > 0

    if (weightMode === "weight") {
      const addedKg = validInput
        ? roundQuantity(weightUnit === "g" ? parsedWeightInput / 1000 : parsedWeightInput)
        : 0
      return resolveEffectiveUnitPrice(
        weightModalProduct,
        roundQuantity(existingWeightCartQty + addedKg),
        isWholesaleMode
      )
    }

    // "amount" mode: check if cart-wide wholesale or resulting kg at wholesale price meets threshold
    if (isWholesaleMode) {
      return resolveEffectiveUnitPrice(weightModalProduct, existingWeightCartQty, true)
    }

    const wholesalePrice =
      weightModalProduct.wholesale_price != null
        ? Number(weightModalProduct.wholesale_price)
        : null
    const minQty =
      weightModalProduct.wholesale_min_qty != null
        ? Number(weightModalProduct.wholesale_min_qty)
        : null

    if (
      validInput &&
      wholesalePrice != null &&
      Number.isFinite(wholesalePrice) &&
      wholesalePrice > 0 &&
      minQty != null &&
      Number.isFinite(minQty) &&
      minQty > 0
    ) {
      const qtyAtWholesale = roundQuantity(parsedWeightInput / wholesalePrice)
      if (roundQuantity(existingWeightCartQty + qtyAtWholesale) >= minQty) {
        return { unitPrice: wholesalePrice, isWholesaleApplied: true }
      }
    }

    return resolveEffectiveUnitPrice(
      weightModalProduct,
      existingWeightCartQty,
      false
    )
  })()

  const scaleUnitPrice = scalePricing.unitPrice
  const scaleComputedQtyKg = (() => {
    if (!weightModalProduct || !Number.isFinite(parsedWeightInput) || parsedWeightInput <= 0) {
      return 0
    }
    if (weightMode === "amount") {
      if (scaleUnitPrice <= 0) return 0
      return roundQuantity(parsedWeightInput / scaleUnitPrice)
    }
    return roundQuantity(weightUnit === "g" ? parsedWeightInput / 1000 : parsedWeightInput)
  })()
  const scaleComputedPrice =
    scaleComputedQtyKg > 0 && scaleUnitPrice >= 0
      ? roundCurrency(scaleComputedQtyKg * scaleUnitPrice)
      : 0

  const handleWeightModalSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!weightModalProduct) return
    if (weightMode === "amount" && scaleUnitPrice <= 0) {
      setWeightModalError("Este producto no tiene un precio por kg válido.")
      return
    }
    if (weightMode === "weight" && (!Number.isFinite(scaleUnitPrice) || scaleUnitPrice < 0)) {
      setWeightModalError("Este producto no tiene un precio por kg válido.")
      return
    }
    if (!Number.isFinite(scaleComputedQtyKg) || scaleComputedQtyKg <= 0) {
      setWeightModalError(
        weightMode === "amount"
          ? "Ingresá un importe válido mayor a cero."
          : "Ingresá un peso válido mayor a cero."
      )
      return
    }
    addToCart(weightModalProduct, scaleComputedQtyKg)
    setWeightModalProduct(null)
    setWeightModalError(null)
  }

  const handleOpenCheckout = () => {
    setAmountTendered(total)
    setSelectedCustomerId("")
    setCustomerSearchQuery("")
    setDeliveryStatus(theme.vertical === "food" ? "pending" : "delivered")
    setCheckoutError(null)
    setCheckoutOpen(true)
  }

  const handleConfirmSale = () => {
    if (cart.length === 0) return
    if (paymentMethod === "cash" && amountTendered < total) {
      setCheckoutError("El monto recibido no puede ser menor al total.")
      return
    }
    if (paymentMethod === "credit" && !selectedCustomerId) {
      setCheckoutError("Debe seleccionar un cliente para registrar la venta a cuenta corriente (fiado).")
      return
    }

    startTransition(async () => {
      const res = await processSaleAction({
        businessId,
        items: resolvedCart.map((item) => ({
          product_id: item.product_id,
          product_name: item.product_name,
          barcode: item.barcode,
          unit_price: item.unit_price,
          unit_cost: item.unit_cost,
          quantity: item.quantity,
        })),
        paymentMethod,
        discountAmount,
        discountType: discountAmount > 0 ? discountType : null,
        amountTendered: paymentMethod === "cash" ? amountTendered : null,
        customerId: paymentMethod === "credit" ? selectedCustomerId : null,
        deliveryStatus: theme.vertical === "food" ? deliveryStatus : "delivered",
      })

      if (res.error) {
        setCheckoutError(res.error)
        return
      }

      // Sync local product stock immediately without reloading the POS route
      const soldById = new Map<string, number>()
      for (const item of cart) {
        soldById.set(item.product_id, (soldById.get(item.product_id) ?? 0) + item.quantity)
      }
      setProducts((prev) =>
        prev.map((p) => {
          const sold = soldById.get(p.id)
          return sold ? { ...p, stock: roundQuantity(p.stock - sold) } : p
        })
      )

      // Success
      const selCustomer = customerList.find((c) => c.id === selectedCustomerId)
      const rpcNewDebt = (res.data as { new_debt?: number } | undefined)?.new_debt
      const newDebt =
        paymentMethod === "credit"
          ? Number(rpcNewDebt) || Number(selCustomer?.current_debt || 0) + total
          : undefined

      if (paymentMethod === "credit" && selectedCustomerId && newDebt !== undefined) {
        setCustomerList((prev) =>
          prev.map((c) =>
            c.id === selectedCustomerId ? { ...c, current_debt: newDebt } : c
          )
        )
      }

      setCompletedSale({
        saleId: (res.data as { sale_id: string })?.sale_id || "TICKET-001",
        total,
        changeDue: (res.data as { change_due: number })?.change_due ?? changeDue,
        items: [...resolvedCart],
        paymentMethod,
        deliveryStatus: theme.vertical === "food" ? deliveryStatus : "delivered",
        customerName: paymentMethod === "credit" ? selCustomer?.name : undefined,
        customerPhone: paymentMethod === "credit" ? selCustomer?.phone : undefined,
        newDebt,
        timestamp: new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
      })

      setCheckoutOpen(false)
      clearCart()
    })
  }

  const handleNewSale = () => {
    setCompletedSale(null)
    clearCart()
  }

  return (
    <div className="flex flex-col lg:flex-row gap-6 min-h-[calc(100vh-8rem)]">
      {/* LEFT COLUMN: Barcode Scanner, Search & Catalog Grid */}
      <div className="flex-1 flex flex-col space-y-4 min-w-0">
        {/* Barcode Scanner Inputs: USB Hardware Pistol + Mobile/Webcam Camera */}
        <div className="relative">
          <div className="flex items-center gap-2">
            <form onSubmit={handleBarcodeSubmit} className="relative flex-1">
              <div className={`absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none ${theme.primaryText}`}>
                <Barcode className="w-5 h-5" />
              </div>
              <input
                ref={barcodeInputRef}
                type="text"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Escanear código o usar multiplicador (ej: 3*código + Enter)..."
                className={`w-full pl-11 pr-28 py-3 bg-white border-2 border-neutral-200 ${theme.primaryRing} rounded-xl text-[#1E293B] placeholder:text-[#64748B] text-sm outline-none transition-all shadow-inner`}
              />
              <div className="absolute inset-y-0 right-1.5 flex items-center gap-1">
                <span
                  className="hidden sm:inline text-[10px] font-mono bg-neutral-100 text-neutral-600 px-2 py-1 rounded border border-neutral-200"
                  title="Escribí cantidad* y escaneá o ingresá el código"
                >
                  ej: 3*código
                </span>
              </div>
            </form>

            <button
              type="button"
              onClick={() => setIsCameraScannerOpen(true)}
              className="flex items-center gap-2 px-4 py-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-bold text-xs shadow-xs transition-colors shrink-0 cursor-pointer"
              title="Abrir cámara para escanear con el celular o notebook"
            >
              <Camera className={`w-4 h-4 ${theme.primaryText}`} />
              <span className="hidden sm:inline">Cámara</span>
            </button>

            {theme.vertical === "food" && (
              <Link
                href="/dashboard/orders"
                className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs shadow-xs transition-colors shrink-0"
                title="Ver pedidos y comandas en cocina / mostrador"
              >
                <UtensilsCrossed className="w-4 h-4 text-rose-600" />
                <span className="hidden sm:inline">Pedidos / Cocina</span>
              </Link>
            )}
          </div>

          {barcodeAlert && (
            <div className="mt-2 p-3 text-xs rounded-xl bg-red-50 border border-red-200 text-red-900 flex items-center justify-between shadow-xs">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{barcodeAlert}</span>
              </div>
              <button
                type="button"
                onClick={() => setBarcodeAlert(null)}
                className="text-red-400 hover:text-red-700 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {stockWarning && (
            <div
              role="status"
              className="mt-2 p-3 text-xs rounded-xl bg-amber-50 border border-amber-300 text-amber-950 flex items-center justify-between gap-2 shadow-xs"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong className="font-bold">Aviso de stock:</strong> {stockWarning}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setStockWarning(null)}
                className="text-amber-600 hover:text-amber-900 p-1 shrink-0"
                aria-label="Cerrar aviso de stock"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Search Bar & Category Filter Pills */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nombre o código de barras..."
              className={`w-full pl-9 pr-3 py-2 bg-white border border-neutral-200 ${theme.primaryRing} rounded-xl text-sm text-[#1E293B] placeholder:text-[#64748B] outline-none`}
            />
          </div>

          {/* Category Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className={`text-xs px-3 py-2 rounded-xl border whitespace-nowrap transition-all cursor-pointer ${
                selectedCategory === "all"
                  ? `${theme.primaryBg} text-white font-bold ${theme.primaryBorder}`
                  : "bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300 hover:text-[#1E293B]"
              }`}
            >
              Todos ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`text-xs px-3 py-2 rounded-xl border whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === cat.id
                    ? `${theme.primaryBg} text-white font-bold ${theme.primaryBorder}`
                    : "bg-white text-neutral-600 border-neutral-200 hover:border-neutral-300 hover:text-[#1E293B]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Product Catalog Cards Grid */}
        <div className="flex-1 overflow-y-auto pr-1">
          {filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 border border-dashed border-neutral-800 rounded-2xl text-neutral-500 text-sm">
              <ShoppingBag className="w-8 h-8 mb-2 opacity-50" />
              <span>No se encontraron productos coincidentes</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredProducts.map((p) => {
                const inCart = cart.find((item) => item.product_id === p.id)
                const isWeighted = p.sale_unit === "kg"
                const hasPackQuickAdd =
                  p.wholesale_price != null &&
                  p.wholesale_min_qty != null &&
                  p.wholesale_min_qty > 1 &&
                  !isWeighted
                const isLowStockForPack =
                  hasPackQuickAdd &&
                  p.wholesale_min_qty != null &&
                  p.stock < Number(p.wholesale_min_qty)
                return (
                  <div
                    key={p.id}
                    className={`group relative rounded-2xl bg-white border border-neutral-200 hover:${theme.primaryBorder} hover:shadow-md transition-all flex flex-col justify-between shadow-sm`}
                  >
                    {inCart && (
                      <span
                        className={`absolute -top-2 -right-2 min-w-6 h-6 px-1.5 rounded-full ${theme.primaryBg} text-white font-extrabold text-xs flex items-center justify-center shadow-lg ${theme.shadow} pointer-events-none`}
                      >
                        {inCart.sale_unit === "kg"
                          ? inCart.quantity < 1
                            ? `${Math.round(inCart.quantity * 1000)}g`
                            : `${Number(inCart.quantity.toFixed(2))}kg`
                          : inCart.quantity}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCatalogProductClick(p)}
                      className="w-full p-3.5 text-left flex-1 flex flex-col justify-between cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1663A8]"
                    >
                      <div className="w-full">
                        <div className="flex items-center justify-between text-[11px] text-neutral-400 mb-1.5 gap-1">
                          <span className="font-mono bg-neutral-100 text-neutral-600 px-1.5 py-0.5 rounded text-[10px] truncate">
                            {p.barcode || "Sin código"}
                          </span>
                          <span
                            className={`font-semibold shrink-0 ${
                              p.stock <= 0 ? "text-amber-600" : "text-emerald-500"
                            }`}
                          >
                            Stock: {p.stock}
                            {isWeighted ? " kg" : ""}
                          </span>
                        </div>
                        <h4 className={`text-sm font-semibold text-[#1E293B] group-hover:${theme.primaryText} line-clamp-2 transition-colors`}>
                          {p.name}
                        </h4>
                      </div>

                      <div className="w-full mt-3 pt-2 border-t border-neutral-100 flex items-center justify-between gap-1">
                        <div className="flex items-baseline gap-1 min-w-0">
                          <span className={`text-base font-extrabold ${theme.primaryText}`}>
                            ${Number(p.sale_price).toLocaleString("es-AR")}
                          </span>
                          {isWeighted && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold shrink-0">
                              <Scale className="w-2.5 h-2.5" />
                              / kg
                            </span>
                          )}
                        </div>
                        <span className={`w-6 h-6 rounded-lg bg-neutral-100 group-hover:${theme.primaryBg} group-hover:text-white text-neutral-700 flex items-center justify-center text-xs transition-colors shrink-0`}>
                          {isWeighted ? (
                            <Scale className="w-3.5 h-3.5" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                        </span>
                      </div>
                    </button>

                    {hasPackQuickAdd && p.wholesale_min_qty != null && (
                      <div className="px-3.5 pb-3 pt-0">
                        <button
                          type="button"
                          onClick={() => addToCart(p, Number(p.wholesale_min_qty))}
                          className={`w-full py-1 px-2 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                            isLowStockForPack
                              ? "bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-800"
                              : "bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700"
                          }`}
                          title={
                            isLowStockForPack
                              ? `Stock bajo (${p.stock}) — Agregar ${p.wholesale_min_qty} unidades a precio mayorista ($${Number(p.wholesale_price).toLocaleString("es-AR")} c/u)`
                              : `Agregar ${p.wholesale_min_qty} unidades a precio mayorista ($${Number(p.wholesale_price).toLocaleString("es-AR")} c/u)`
                          }
                        >
                          <Boxes className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            + {formatPackLabel(p.pack_label)} (x{p.wholesale_min_qty})
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT COLUMN: Interactive Cart & Checkout Panel */}
      <div className="w-full lg:w-96 flex flex-col bg-white border border-neutral-200 rounded-2xl shadow-sm overflow-hidden shrink-0">
        {/* Cart Header */}
        <div className="p-4 border-b border-neutral-200 bg-neutral-50/80 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShoppingBag className={`w-5 h-5 ${theme.primaryText}`} />
              <h3 className="font-bold text-[#1E293B] text-base">Carrito de Venta</h3>
              <span className="text-xs font-mono bg-neutral-100 text-neutral-600 px-2 py-0.5 rounded-full">
                {cart.reduce((acc, i) => acc + (i.sale_unit === "kg" ? 1 : i.quantity), 0)} ítems
              </span>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                className="text-xs text-neutral-400 hover:text-red-400 transition-colors cursor-pointer"
              >
                Vaciar
              </button>
            )}
          </div>

          {hasWholesaleCatalog && (
            <button
              type="button"
              onClick={() => setIsWholesaleMode((prev) => !prev)}
              aria-pressed={isWholesaleMode}
              className={`w-full px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-all cursor-pointer ${
                isWholesaleMode
                  ? "bg-indigo-600 border-indigo-600 text-white shadow-xs"
                  : "bg-white border-neutral-200 text-neutral-600 hover:border-indigo-300 hover:text-indigo-700"
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Boxes className="w-3.5 h-3.5" />
                <span>Tarifa Mayorista</span>
              </span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-extrabold uppercase tracking-wide ${
                  isWholesaleMode
                    ? "bg-white/20 text-white"
                    : "bg-neutral-100 text-neutral-500"
                }`}
              >
                {isWholesaleMode ? "Activa" : "Inactiva"}
              </span>
            </button>
          )}
        </div>

        {/* Cart Items List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[220px] max-h-[420px]">
          {resolvedCart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-neutral-500 text-sm">
              <ShoppingBag className="w-10 h-10 mb-2 opacity-30" />
              <p>El carrito está vacío</p>
              <p className="text-xs text-neutral-400 mt-1">
                Escaneá un código de barras o tocá un producto para agregarlo
              </p>
            </div>
          ) : (
            resolvedCart.map((item) => {
              const isWeighted = item.sale_unit === "kg"
              const stepDelta = isWeighted ? 0.1 : 1
              const lineTotal = roundCurrency(item.quantity * item.unit_price)
              const showRetailStrike =
                item.isWholesaleApplied && item.unit_price < item.sale_price
              const isOverStock =
                item.quantity > item.maxStock || item.maxStock <= 0
              const projectedStock = roundQuantity(item.maxStock - item.quantity)
              return (
                <div
                  key={item.product_id}
                  className={`p-3 rounded-xl border text-sm space-y-2 ${
                    isOverStock
                      ? "bg-amber-50/70 border-amber-300"
                      : "bg-neutral-50 border-neutral-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h5 className="font-medium text-[#1E293B] truncate text-xs" title={item.product_name}>
                          {item.product_name}
                        </h5>
                        {item.isWholesaleApplied && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                            Mayorista
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-neutral-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        {showRetailStrike && (
                          <span className="line-through text-neutral-400">
                            ${item.sale_price.toLocaleString("es-AR")}
                          </span>
                        )}
                        <span className={item.isWholesaleApplied ? "text-indigo-700 font-semibold" : ""}>
                          ${item.unit_price.toLocaleString("es-AR")} {isWeighted ? "/ kg" : "c/u"}
                        </span>
                      </div>
                    </div>

                    {/* Quantity Stepper */}
                    <div className="flex items-center gap-1 bg-white p-1 rounded-lg border border-neutral-200 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.product_id, -stepDelta)}
                        title={isWeighted ? "Restar 100 g" : "Restar 1"}
                        className="p-1 rounded text-neutral-500 hover:text-[#1E293B] hover:bg-neutral-100"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className={`${
                          isWeighted ? "min-w-[4.25rem] px-1" : "w-6"
                        } text-center font-bold text-xs text-[#1E293B] whitespace-nowrap`}
                      >
                        {isWeighted ? formatWeightedQuantity(item.quantity) : item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.product_id, stepDelta)}
                        title={isWeighted ? "Sumar 100 g" : "Sumar 1"}
                        className="p-1 rounded text-neutral-500 hover:text-[#1E293B] hover:bg-neutral-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Line Total & Delete */}
                    <div className="text-right shrink-0">
                      <div className="font-bold text-[#1E293B] text-xs">
                        ${lineTotal.toLocaleString("es-AR")}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.product_id)}
                        className="text-neutral-400 hover:text-red-400 p-0.5 mt-0.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isOverStock && (
                    <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-100/90 border border-amber-300 text-amber-950 text-[11px] font-bold">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span>
                        {item.maxStock <= 0
                          ? `Sin stock (${formatStockShort(item.maxStock, isWeighted)}) · Quedará en ${formatStockProjected(projectedStock, isWeighted)}`
                          : `Stock: ${formatStockShort(item.maxStock, isWeighted)} · Quedará en ${formatStockProjected(projectedStock, isWeighted)}`}
                      </span>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        {/* Cart Summary & Checkout Action */}
        <div className="p-4 border-t border-neutral-200 bg-neutral-50/80 space-y-3">
          {/* Discount Trigger */}
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => setShowDiscountModal(true)}
              className={`${theme.primaryText} hover:opacity-80 font-medium inline-flex items-center gap-1 cursor-pointer`}
            >
              <Percent className="w-3.5 h-3.5" />
              {discountAmount > 0
                ? `Descuento aplicado: -$${discountAmount.toLocaleString("es-AR")}`
                : "Aplicar descuento global"}
            </button>
            {discountAmount > 0 && (
              <button
                type="button"
                onClick={() => setDiscountValue(0)}
                className="text-neutral-400 hover:text-neutral-600 text-[10px] cursor-pointer"
              >
                Quitar
              </button>
            )}
          </div>

          {/* Subtotal & Discount rows */}
          {discountAmount > 0 && (
            <div className="space-y-1 text-xs text-neutral-400 border-t border-neutral-100 pt-2">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>${subtotal.toLocaleString("es-AR")}</span>
              </div>
              <div className="flex justify-between text-amber-600 font-medium">
                <span>Descuento:</span>
                <span>-${discountAmount.toLocaleString("es-AR")}</span>
              </div>
            </div>
          )}

          {/* TOTAL BANNER */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-sm font-semibold text-neutral-600">Total a Pagar</span>
            <span className={`text-2xl font-black ${theme.primaryText}`}>
              ${total.toLocaleString("es-AR")} <span className="text-xs text-neutral-400 font-normal">{currency}</span>
            </span>
          </div>

          {/* Cart-Level Stock Overrun Warning (non-blocking) */}
          {overStockItems.length > 0 && (
            <div
              role="alert"
              className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2 shadow-2xs"
            >
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span className="leading-snug">
                <strong className="font-bold">Aviso de stock:</strong>{" "}
                {overStockItems.length === 1
                  ? "1 producto supera el stock disponible (quedará negativo al cobrar). Podés continuar igual."
                  : `${overStockItems.length} productos superan el stock disponible (quedarán negativos al cobrar). Podés continuar igual.`}
              </span>
            </div>
          )}

          {/* Big Action Button */}
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={handleOpenCheckout}
            className={`w-full py-3.5 px-4 rounded-xl ${theme.primaryBg} ${theme.primaryHoverBg} disabled:opacity-40 disabled:pointer-events-none text-white font-extrabold text-base tracking-wide flex items-center justify-center gap-2 shadow-lg ${theme.shadow} transition-all cursor-pointer`}
          >
            <Banknote className="w-5 h-5" />
            <span>COBRAR (${total.toLocaleString("es-AR")})</span>
          </button>
        </div>
      </div>

      {/* MODAL 1: Discount Dialog */}
      {showDiscountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white border border-neutral-200 rounded-3xl p-6 shadow-2xl text-[#1E293B] space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <h4 className="font-bold text-[#1E293B] text-base">Descuento Global</h4>
              <button
                type="button"
                onClick={() => setShowDiscountModal(false)}
                className="text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 p-1 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDiscountType("percentage")}
                className={`py-2.5 rounded-xl font-bold text-xs border transition-all ${
                  discountType === "percentage"
                    ? "bg-[#1663A8]/15 text-[#1E293B] border-[#1663A8] ring-1 ring-[#1663A8]"
                    : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                }`}
              >
                Porcentaje (%)
              </button>
              <button
                type="button"
                onClick={() => setDiscountType("fixed")}
                className={`py-2.5 rounded-xl font-bold text-xs border transition-all ${
                  discountType === "fixed"
                    ? "bg-[#1663A8]/15 text-[#1E293B] border-[#1663A8] ring-1 ring-[#1663A8]"
                    : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                }`}
              >
                Monto fijo ($)
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-neutral-600 mb-1.5 block">
                {discountType === "percentage" ? "Porcentaje de descuento" : "Importe de descuento en pesos"}
              </label>
              <input
                type="number"
                min="0"
                value={discountValue || ""}
                onChange={(e) => setDiscountValue(Number(e.target.value))}
                placeholder={discountType === "percentage" ? "Ej. 10%" : "Ej. 500"}
                className="w-full p-3 bg-neutral-50 border border-neutral-200 focus:bg-white focus:border-[#1663A8] rounded-xl text-[#1E293B] font-bold text-lg outline-none transition-all"
                autoFocus
              />
            </div>

            <button
              type="button"
              onClick={() => setShowDiscountModal(false)}
              className="w-full py-3 rounded-xl bg-[#1663A8] hover:bg-[#12518A] text-white font-bold text-sm shadow-xs transition-colors"
            >
              Aplicar Descuento
            </button>
          </div>
        </div>
      )}

      {/* MODAL 2: Checkout & Payment Modal ("Cobrar") */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-lg bg-white border border-neutral-200 rounded-3xl p-6 sm:p-7 shadow-2xl text-[#1E293B] space-y-5 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div>
                <h3 className="font-extrabold text-[#1E293B] text-xl">Confirmar Cobro</h3>
                <p className="text-xs text-neutral-400">Seleccioná el método de pago</p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 p-1.5 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {checkoutError && (
              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{checkoutError}</span>
              </div>
            )}

            {/* Total Highlight */}
            <div className={`p-4 rounded-2xl bg-neutral-50/80 border ${theme.badgeBorder} flex items-center justify-between`}>
              <span className="text-xs sm:text-sm text-neutral-500 font-semibold">Total de la venta:</span>
              <span className={`text-3xl font-black ${theme.primaryText}`}>
                ${total.toLocaleString("es-AR")} <span className="text-xs text-neutral-500 font-bold">{currency}</span>
              </span>
            </div>

            {/* Payment Method Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { id: "cash", label: "Efectivo", icon: Banknote },
                { id: "transfer", label: "Transferencia / QR", icon: QrCode },
                { id: "debit_card", label: "Tarjeta Débito", icon: CreditCard },
                { id: "credit_card", label: "Tarjeta Crédito", icon: CreditCard },
                { id: "credit", label: "Fiado / Cta. Cte.", icon: Wallet, isCredit: true },
              ].map((m) => {
                const Icon = m.icon
                const isSelected = paymentMethod === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(m.id as typeof paymentMethod)
                      setCheckoutError(null)
                    }}
                    className={`p-3 rounded-xl border flex items-center gap-2 font-bold text-xs transition-all cursor-pointer ${
                      isSelected
                        ? m.isCredit
                          ? "bg-purple-50 border-purple-500 text-purple-900 ring-1 ring-purple-500 shadow-xs"
                          : `${theme.badgeBg} ${theme.primaryBorder} text-[#1E293B] ring-1 ${theme.primaryRing} shadow-xs`
                        : "bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-50 hover:border-neutral-300"
                    } ${m.isCredit ? "col-span-2 sm:col-span-1" : ""}`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isSelected
                          ? m.isCredit
                            ? "text-purple-600"
                            : theme.primaryText
                          : "text-neutral-400"
                      }`}
                    />
                    <span className="truncate">{m.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Credit / Fiado Mode: Select Customer */}
            {paymentMethod === "credit" && (
              <div className="p-4 rounded-2xl bg-purple-50/70 border border-purple-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-purple-700" />
                    <label className="text-xs font-bold text-purple-950">
                      Cliente de Cuenta Corriente (Fiado)
                    </label>
                  </div>
                  {selectedCustomerId && (
                    <button
                      type="button"
                      onClick={() => setSelectedCustomerId("")}
                      className="text-[11px] font-semibold text-purple-700 hover:text-purple-900 underline cursor-pointer"
                    >
                      Cambiar cliente
                    </button>
                  )}
                </div>

                {!selectedCustomerId ? (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={customerSearchQuery}
                        onChange={(e) => setCustomerSearchQuery(e.target.value)}
                        placeholder="Buscar por nombre, teléfono o DNI..."
                        className="w-full pl-8 pr-3 py-2 bg-white border border-purple-200 rounded-xl text-xs text-[#1E293B] placeholder:text-neutral-400 outline-none focus:border-purple-500 shadow-2xs"
                      />
                    </div>

                    <div className="max-h-40 overflow-y-auto space-y-1 pr-1 divide-y divide-purple-100">
                      {filteredCustomers.length === 0 ? (
                        <div className="py-4 text-center text-xs text-neutral-500">
                          {customerList.length === 0 ? (
                            <div className="space-y-1">
                              <p className="font-semibold text-neutral-700">No hay clientes dados de alta</p>
                              <a
                                href="/dashboard/customers"
                                target="_blank"
                                rel="noreferrer"
                                className="text-purple-700 font-bold hover:underline inline-flex items-center gap-1"
                              >
                                Crear clientes en el módulo Clientes →
                              </a>
                            </div>
                          ) : (
                            <p>No se encontraron clientes con "{customerSearchQuery}"</p>
                          )}
                        </div>
                      ) : (
                        filteredCustomers.map((c) => {
                          const hasDebt = c.current_debt > 0
                          const exceedsLimit =
                            c.credit_limit > 0 && c.current_debt + total > c.credit_limit

                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                setSelectedCustomerId(c.id)
                                setCheckoutError(null)
                              }}
                              className="w-full text-left p-2 rounded-xl hover:bg-white/80 transition-colors flex items-center justify-between gap-2 group border border-transparent hover:border-purple-200 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-xs text-neutral-800 group-hover:text-purple-900 truncate">
                                  {c.name}
                                </div>
                                <div className="text-[10px] text-neutral-500 flex items-center gap-2">
                                  {c.phone && <span>📞 {c.phone}</span>}
                                  {c.dni_cuil && <span>DNI: {c.dni_cuil}</span>}
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <div className="text-[9px] font-medium text-neutral-500">Deuda actual:</div>
                                <div
                                  className={`text-xs font-black ${
                                    hasDebt ? "text-amber-700" : "text-emerald-700"
                                  }`}
                                >
                                  ${c.current_debt.toLocaleString("es-AR")}
                                </div>
                                {exceedsLimit && (
                                  <span className="text-[9px] font-bold text-red-600 uppercase">
                                    Excede límite
                                  </span>
                                )}
                              </div>
                            </button>
                          )
                        })
                      )}
                    </div>
                  </div>
                ) : (
                  (() => {
                    const sel = customerList.find((c) => c.id === selectedCustomerId)
                    if (!sel) return null
                    const newDebt = sel.current_debt + total
                    const exceeds = sel.credit_limit > 0 && newDebt > sel.credit_limit

                    return (
                      <div className="space-y-2">
                        <div className="p-3 bg-white rounded-xl border border-purple-200 shadow-2xs space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 font-black text-xs flex items-center justify-center">
                                {sel.name.slice(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <h4 className="font-black text-xs text-neutral-900">{sel.name}</h4>
                                <p className="text-[10px] text-neutral-500">
                                  {sel.phone || "Sin teléfono"} {sel.dni_cuil ? `• DNI ${sel.dni_cuil}` : ""}
                                </p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
                              Seleccionado
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-neutral-100 text-[11px]">
                            <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-100">
                              <span className="text-neutral-500 block text-[10px]">Deuda actual</span>
                              <span className="font-bold text-neutral-800">
                                ${sel.current_debt.toLocaleString("es-AR")}
                              </span>
                            </div>
                            <div className="p-2 rounded-lg bg-purple-100/60 border border-purple-200">
                              <span className="text-purple-900 block text-[10px] font-semibold">
                                Nueva deuda tras venta
                              </span>
                              <span className="font-black text-purple-900 text-xs">
                                ${newDebt.toLocaleString("es-AR")}
                              </span>
                            </div>
                          </div>

                          {sel.credit_limit > 0 && (
                            <div className="flex items-center justify-between text-[10px] pt-1 text-neutral-500 font-medium">
                              <span>Límite de crédito asignado:</span>
                              <span className="font-bold text-neutral-700">
                                ${sel.credit_limit.toLocaleString("es-AR")}
                              </span>
                            </div>
                          )}
                        </div>

                        {exceeds && (
                          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-[11px] font-semibold flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                            <span>
                              Aviso: La nueva deuda (${newDebt.toLocaleString("es-AR")}) superará el límite de crédito (${sel.credit_limit.toLocaleString("es-AR")}).
                            </span>
                          </div>
                        )}
                      </div>
                    )
                  })()
                )}
              </div>
            )}

            {/* Cash Mode: Tendered Amount & Change Calculation */}
            {paymentMethod === "cash" && (
              <div className="p-4 rounded-2xl bg-neutral-50/70 border border-neutral-200 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-neutral-700">
                    Monto recibido en efectivo
                  </label>
                  <span className="text-xs text-neutral-400 font-medium">
                    Mínimo: ${total.toLocaleString("es-AR")}
                  </span>
                </div>

                <input
                  type="number"
                  min={total}
                  value={amountTendered || ""}
                  onChange={(e) => setAmountTendered(Number(e.target.value))}
                  placeholder="Ingrese el monto recibido"
                  className={`w-full p-3 rounded-xl bg-white border border-neutral-200 ${theme.primaryRing} font-black text-2xl text-[#1E293B] outline-none shadow-inner transition-colors`}
                />

                {/* Quick Bill Chips */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setAmountTendered(total)}
                    className={`text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-neutral-200 text-neutral-700 hover:${theme.primaryBorder} shadow-2xs cursor-pointer`}
                  >
                    Exacto
                  </button>
                  {[1000, 2000, 5000, 10000, 20000].map((bill) => (
                    <button
                      key={bill}
                      type="button"
                      onClick={() => setAmountTendered((prev) => prev + bill)}
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg bg-white border border-neutral-200 ${theme.primaryText} hover:${theme.primaryBorder} shadow-2xs cursor-pointer`}
                    >
                      +${bill.toLocaleString("es-AR")}
                    </button>
                  ))}
                </div>

                {/* Dynamic Change Banner */}
                <div className="pt-2.5 border-t border-neutral-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Vuelto a entregar:</span>
                  <span
                    className={`text-xl font-black ${
                      changeDue > 0 ? "text-emerald-600" : "text-neutral-500"
                    }`}
                  >
                    ${changeDue.toLocaleString("es-AR")}
                  </span>
                </div>
              </div>
            )}

            {/* Food Vertical Delivery Status Selector */}
            {theme.vertical === "food" && (
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                    <UtensilsCrossed className="w-4 h-4 text-amber-700" />
                    <span>Estado del Pedido (Comanda):</span>
                  </div>
                  <span className="text-[10px] font-semibold text-amber-800">
                    {deliveryStatus === "pending" ? "Para preparar" : "Retira en el acto"}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryStatus("pending")}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      deliveryStatus === "pending"
                        ? "bg-amber-500 text-white border-amber-600 shadow-xs"
                        : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>No entregado (Pendiente)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryStatus("delivered")}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      deliveryStatus === "delivered"
                        ? "bg-emerald-600 text-white border-emerald-700 shadow-xs"
                        : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Entregado</span>
                  </button>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isPending}
                onClick={() => setCheckoutOpen(false)}
                className="flex-1 py-3.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold text-xs transition-colors cursor-pointer"
              >
                Cancelar
              </button>

              <button
                type="button"
                disabled={isPending}
                onClick={handleConfirmSale}
                className={`flex-1 py-3.5 rounded-xl ${theme.primaryBg} ${theme.primaryHoverBg} disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-md ${theme.shadow} transition-all cursor-pointer`}
              >
                {isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Registrando venta...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirmar Venta</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Post-Sale Receipt & Ticket Modal */}
      {completedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-white border border-neutral-200 rounded-3xl p-6 shadow-2xl text-[#1E293B] space-y-5 text-center animate-fadeIn">
            {/* Printable Ticket Area */}
            <div id="thermal-receipt" className="space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 mx-auto flex items-center justify-center shadow-xs">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <div>
                <h3 className="font-extrabold text-[#1E293B] text-xl">¡Venta Exitosa!</h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  {businessName} • {completedSale.timestamp}
                </p>
                <span className="text-[10px] font-mono text-neutral-400">
                  ID: {completedSale.saleId.slice(0, 8)}
                </span>
              </div>

              {/* Credit / Fiado Pill */}
              {completedSale.paymentMethod === "credit" && (
                <div className="p-3 rounded-2xl bg-purple-50 border border-purple-200 text-purple-900 text-xs text-left space-y-1">
                  <div className="flex items-center justify-between font-bold">
                    <span className="flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-purple-700" />
                      Cuenta Corriente (Fiado)
                    </span>
                    <span className="text-[10px] bg-purple-200/70 text-purple-800 px-2 py-0.5 rounded-full font-semibold">
                      Pendiente
                    </span>
                  </div>
                  <p className="text-purple-800 text-[11px]">
                    Cliente: <strong className="font-extrabold">{completedSale.customerName}</strong>
                  </p>
                  {completedSale.newDebt !== undefined && (
                    <p className="text-[10px] text-purple-700 font-semibold">
                      Deuda acumulada: ${completedSale.newDebt.toLocaleString("es-AR")}
                    </p>
                  )}
                </div>
              )}

              {/* Delivery Status Pill for Food */}
              {theme.vertical === "food" && (
                <div
                  className={`p-3 rounded-2xl border text-xs text-left flex items-center justify-between ${
                    completedSale.deliveryStatus === "pending"
                      ? "bg-amber-50 border-amber-200 text-amber-900"
                      : "bg-emerald-50 border-emerald-200 text-emerald-900"
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-bold">
                    {completedSale.deliveryStatus === "pending" ? (
                      <Clock className="w-4 h-4 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    )}
                    {completedSale.deliveryStatus === "pending"
                      ? "Comanda No Entregada (Cocina)"
                      : "Comanda Entregada"}
                  </span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      completedSale.deliveryStatus === "pending"
                        ? "bg-amber-200 text-amber-900"
                        : "bg-emerald-200 text-emerald-900"
                    }`}
                  >
                    {completedSale.deliveryStatus === "pending" ? "Pendiente" : "Listo"}
                  </span>
                </div>
              )}

              {/* Vuelto Highlight */}
              {completedSale.changeDue > 0 && (
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800">
                  <div className="text-[11px] font-semibold text-emerald-700">Vuelto a entregar:</div>
                  <div className="text-2xl font-black text-emerald-700">
                    ${completedSale.changeDue.toLocaleString("es-AR")}
                  </div>
                </div>
              )}

              {/* Items Summary */}
              <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 text-left text-xs space-y-2 max-h-36 overflow-y-auto">
                {completedSale.items.map((item) => (
                  <div key={item.product_id} className="flex justify-between items-start gap-2 text-neutral-700">
                    <div className="min-w-0 pr-2">
                      <span className="truncate block font-medium">
                        {item.sale_unit === "kg"
                          ? formatWeightedQuantity(item.quantity)
                          : `${item.quantity}x`}{" "}
                        {item.product_name}
                      </span>
                      <span className="text-[10px] text-neutral-400">
                        ${item.unit_price.toLocaleString("es-AR")}{" "}
                        {item.sale_unit === "kg" ? "/ kg" : "c/u"}
                        {item.isWholesaleApplied ? " • Mayorista" : ""}
                      </span>
                    </div>
                    <span className="font-mono font-semibold shrink-0">
                      ${roundCurrency(item.quantity * item.unit_price).toLocaleString("es-AR")}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-neutral-200 flex justify-between font-bold text-[#1E293B] text-sm">
                  <span>TOTAL:</span>
                  <span className={theme.primaryText}>
                    ${completedSale.total.toLocaleString("es-AR")}
                  </span>
                </div>
              </div>
            </div>

            {/* Actions: Print & Next Sale */}
            <div className="space-y-2">
              {completedSale.paymentMethod === "credit" && completedSale.customerPhone && (
                <a
                  href={`https://wa.me/${completedSale.customerPhone.replace(/\D/g, "")}?text=${encodeURIComponent(
                    `¡Hola ${completedSale.customerName || ""}! Te enviamos el comprobante de tu compra fiada por $${completedSale.total.toLocaleString("es-AR")} en ${businessName}.\nTicket #${completedSale.saleId.slice(0, 8)}.\n¡Muchas gracias!`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-xs"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Enviar Ticket por WhatsApp</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                className="w-full py-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-800 font-bold text-xs flex items-center justify-center gap-2 transition-colors border border-neutral-200 shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Ticket</span>
              </button>

              <button
                type="button"
                onClick={handleNewSale}
                className={`w-full py-3.5 rounded-xl ${theme.primaryBg} ${theme.primaryHoverBg} text-white font-black text-sm flex items-center justify-center gap-2 shadow-md ${theme.shadow} transition-all cursor-pointer`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Nueva Venta (Enter / Espacio)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Scale / Weighted Product Modal */}
      {weightModalProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setWeightModalProduct(null)
              setWeightModalError(null)
            }
          }}
        >
          <form
            onSubmit={handleWeightModalSubmit}
            className="w-full max-w-md bg-white border border-neutral-200 rounded-3xl p-6 shadow-2xl text-[#1E293B] space-y-4 animate-fadeIn"
          >
            <div className="flex items-start justify-between border-b border-neutral-100 pb-3 gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                  <Scale className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="font-extrabold text-[#1E293B] text-base truncate">
                    {weightModalProduct.name}
                  </h4>
                  <p className="text-xs text-neutral-500 font-semibold flex items-center gap-1.5">
                    <span>${scaleUnitPrice.toLocaleString("es-AR")} / kg</span>
                    {scalePricing.isWholesaleApplied && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                        Mayorista
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWeightModalProduct(null)
                  setWeightModalError(null)
                }}
                className="text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 p-1 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {weightModalError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{weightModalError}</span>
              </div>
            )}

            {/* Mode Tabs */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setWeightMode("amount")
                  setWeightInputValue("")
                  setWeightModalError(null)
                }}
                className={`py-2.5 px-3 rounded-xl font-bold text-xs border transition-all cursor-pointer ${
                  weightMode === "amount"
                    ? `${theme.badgeBg} text-[#1E293B] ${theme.primaryBorder} ring-1 ${theme.primaryRing}`
                    : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                }`}
              >
                Por importe ($)
              </button>
              <button
                type="button"
                onClick={() => {
                  setWeightMode("weight")
                  setWeightInputValue("")
                  setWeightModalError(null)
                }}
                className={`py-2.5 px-3 rounded-xl font-bold text-xs border transition-all cursor-pointer ${
                  weightMode === "weight"
                    ? `${theme.badgeBg} text-[#1E293B] ${theme.primaryBorder} ring-1 ${theme.primaryRing}`
                    : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                }`}
              >
                Por peso (g / kg)
              </button>
            </div>

            {weightMode === "amount" ? (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-neutral-600 mb-1.5 block">
                    Importe a vender ($)
                  </label>
                  <input
                    ref={weightInputRef}
                    type="number"
                    step="any"
                    min="0"
                    value={weightInputValue}
                    onChange={(e) => {
                      setWeightInputValue(e.target.value)
                      setWeightModalError(null)
                    }}
                    placeholder="Ej. 1000"
                    className="w-full p-3 bg-neutral-50 border border-neutral-200 focus:bg-white focus:border-[#1663A8] rounded-xl text-[#1E293B] font-black text-2xl font-mono outline-none transition-all"
                  />
                </div>

                {/* Quick Amount Presets */}
                <div className="grid grid-cols-4 gap-1.5">
                  {[500, 1000, 2000, 5000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setWeightInputValue(String(preset))
                        setWeightModalError(null)
                      }}
                      className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        weightInputValue === String(preset)
                          ? `${theme.primaryBg} text-white ${theme.primaryBorder}`
                          : "bg-neutral-50 text-neutral-700 border-neutral-200 hover:border-neutral-300"
                      }`}
                    >
                      ${preset.toLocaleString("es-AR")}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-neutral-600">
                      Peso ({weightUnit === "g" ? "gramos" : "kilogramos"})
                    </label>
                    <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setWeightUnit("g")
                          setWeightModalError(null)
                        }}
                        className={`px-2.5 py-0.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                          weightUnit === "g"
                            ? `${theme.primaryBg} text-white`
                            : "text-neutral-600 hover:text-[#1E293B]"
                        }`}
                      >
                        g
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWeightUnit("kg")
                          setWeightModalError(null)
                        }}
                        className={`px-2.5 py-0.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                          weightUnit === "kg"
                            ? `${theme.primaryBg} text-white`
                            : "text-neutral-600 hover:text-[#1E293B]"
                        }`}
                      >
                        kg
                      </button>
                    </div>
                  </div>
                  <input
                    ref={weightInputRef}
                    type="number"
                    step="any"
                    min="0"
                    value={weightInputValue}
                    onChange={(e) => {
                      setWeightInputValue(e.target.value)
                      setWeightModalError(null)
                    }}
                    placeholder={weightUnit === "g" ? "Ej. 250" : "Ej. 1.25"}
                    className="w-full p-3 bg-neutral-50 border border-neutral-200 focus:bg-white focus:border-[#1663A8] rounded-xl text-[#1E293B] font-black text-2xl font-mono outline-none transition-all"
                  />
                </div>

                {/* Quick Weight Presets */}
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: "100g", unit: "g" as const, value: "100" },
                    { label: "250g", unit: "g" as const, value: "250" },
                    { label: "500g", unit: "g" as const, value: "500" },
                    { label: "1kg", unit: "kg" as const, value: "1" },
                  ].map((preset) => {
                    const isActive =
                      weightUnit === preset.unit && weightInputValue === preset.value
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setWeightUnit(preset.unit)
                          setWeightInputValue(preset.value)
                          setWeightModalError(null)
                        }}
                        className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          isActive
                            ? `${theme.primaryBg} text-white ${theme.primaryBorder}`
                            : "bg-neutral-50 text-neutral-700 border-neutral-200 hover:border-neutral-300"
                        }`}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Live Calculation Summary */}
            <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-neutral-500">Peso calculado</p>
                <p className="text-base font-black text-[#1E293B] font-mono">
                  {scaleComputedQtyKg > 0 ? formatWeightedQuantity(scaleComputedQtyKg) : "—"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold text-neutral-500">Importe final</p>
                <p className={`text-xl font-black font-mono ${theme.primaryText}`}>
                  {scaleComputedPrice > 0
                    ? `$${scaleComputedPrice.toLocaleString("es-AR")}`
                    : "$0"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setWeightModalProduct(null)
                  setWeightModalError(null)
                }}
                className="flex-1 py-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold text-xs transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={scaleComputedQtyKg <= 0 || scaleUnitPrice <= 0}
                className={`flex-1 py-3 rounded-xl ${theme.primaryBg} ${theme.primaryHoverBg} disabled:opacity-40 disabled:pointer-events-none text-white font-extrabold text-xs shadow-md ${theme.shadow} transition-all cursor-pointer`}
              >
                Agregar al Carrito
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Camera Barcode Scanner Modal (code-split, mounted on demand) */}
      {isCameraScannerOpen && (
        <CameraScannerModal
          isOpen={isCameraScannerOpen}
          onClose={() => setIsCameraScannerOpen(false)}
          onScan={processBarcode}
        />
      )}
    </div>
  )
}
