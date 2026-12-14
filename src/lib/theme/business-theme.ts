export type BusinessVertical = "minimarket" | "clothing" | "food"

export interface BusinessVerticalOption {
  id: BusinessVertical
  name: string
  shortLabel: string
  badgeLabel: string
  tagline: string
  description: string
  hex: string
  accentName: "orange" | "emerald" | "rose"
}

export interface BusinessTheme {
  vertical: BusinessVertical
  name: string
  shortLabel: string
  badgeLabel: string
  hex: string
  // Tailwind class tokens
  primaryBg: string
  primaryHoverBg: string
  primaryText: string
  primaryBorder: string
  primaryRing: string
  badgeBg: string
  badgeText: string
  badgeBorder: string
  softBg: string
  softBorder: string
  gradientAvatar: string
  bannerGradient: string
  shadow: string
  placeholders: {
    storeName: string
    productSearch: string
    productName: string
    categoryName: string
    supplierName: string
    supplierContact: string
    supplierNotes: string
  }
}

export const VERTICAL_OPTIONS: BusinessVerticalOption[] = [
  {
    id: "minimarket",
    name: "Minimercado, Almacén & Kiosco",
    shortLabel: "Minimercado",
    badgeLabel: "Minimercado",
    tagline: "Venta minorista rápida con pistola de código de barras y fiado",
    description: "Ideal para autoservicios, almacenes de barrio, kioscos, fiambrerías y verdulerías con alta rotación.",
    hex: "#FE9820",
    accentName: "orange",
  },
  {
    id: "clothing",
    name: "Ropa, Calzado & Showroom",
    shortLabel: "Indumentaria",
    badgeLabel: "Indumentaria",
    tagline: "Catálogo ágil y cobro directo de prendas, calzado y accesorios",
    description: "Pensado para tiendas de ropa, calzado, lencería y showrooms con venta rápida sin inventarios engorrosos.",
    hex: "#10B981",
    accentName: "emerald",
  },
  {
    id: "food",
    name: "Comida al paso & Rotisería",
    shortLabel: "Gastronomía",
    badgeLabel: "Gastronomía",
    tagline: "Despacho veloz por mostrador, bebidas y retiro sencillo",
    description: "Para casas de comidas, rotiserías, pizzerías al paso, hamburgueserías y cafeterías sin servicio de mesa.",
    hex: "#EF4444",
    accentName: "rose",
  },
]

export const VERTICAL_THEMES: Record<BusinessVertical, BusinessTheme> = {
  minimarket: {
    vertical: "minimarket",
    name: "Minimercado, Almacén & Kiosco",
    shortLabel: "Minimercado",
    badgeLabel: "Minimercado",
    hex: "#1663A8",
    primaryBg: "bg-[#1663A8]",
    primaryHoverBg: "hover:bg-[#12518A]",
    primaryText: "text-[#1663A8]",
    primaryBorder: "border-[#1663A8]",
    primaryRing: "focus:border-[#1663A8] focus:ring-[#1663A8]",
    badgeBg: "bg-[#1663A8]/10",
    badgeText: "text-[#0C3359]",
    badgeBorder: "border-[#1663A8]/25",
    softBg: "bg-[#F0F7FF]",
    softBorder: "border-[#5AB4F5]/35",
    gradientAvatar: "from-[#0C3359] to-[#1663A8]",
    bannerGradient: "from-[#0C3359] via-[#1663A8] to-[#5AB4F5]",
    shadow: "shadow-[#1663A8]/20",
    placeholders: {
      storeName: "Ej. Almacén Los Primos",
      productSearch: "Buscar por nombre o código de barras (ej: Jabón, 7791290...)",
      productName: "Ej: Jabón Líquido 3L / Arroz 1kg",
      categoryName: "Ej: Lácteos, Fiambres, Limpieza...",
      supplierName: "Ej: Distribuidora Quilmes, Arcor...",
      supplierContact: "Ej: Carlos Preventista, Juan Venta...",
      supplierNotes: "Ej: Pedido mínimo $80.000. Tomar pedidos antes de las 18hs...",
    },
  },
  clothing: {
    vertical: "clothing",
    name: "Ropa, Calzado & Showroom",
    shortLabel: "Indumentaria",
    badgeLabel: "Indumentaria",
    hex: "#1663A8",
    primaryBg: "bg-[#1663A8]",
    primaryHoverBg: "hover:bg-[#12518A]",
    primaryText: "text-[#1663A8]",
    primaryBorder: "border-[#1663A8]",
    primaryRing: "focus:border-[#1663A8] focus:ring-[#1663A8]",
    badgeBg: "bg-[#1663A8]/10",
    badgeText: "text-[#0C3359]",
    badgeBorder: "border-[#1663A8]/25",
    softBg: "bg-[#F0F7FF]",
    softBorder: "border-[#5AB4F5]/35",
    gradientAvatar: "from-[#0C3359] to-[#1663A8]",
    bannerGradient: "from-[#0C3359] via-[#1663A8] to-[#5AB4F5]",
    shadow: "shadow-[#1663A8]/20",
    placeholders: {
      storeName: "Ej. Showroom Aura / Indumentaria Sur",
      productSearch: "Buscar por prenda, talle o código (ej: Remera, Jean...)",
      productName: "Ej: Remera Oversize Algodón / Jean Mom",
      categoryName: "Ej: Remeras, Pantalones, Calzado, Accesorios...",
      supplierName: "Ej: Textil Flores, Mayorista Avellaneda...",
      supplierContact: "Ej: Sofía Ventas, Taller Norte...",
      supplierNotes: "Ej: Reposición de temporada los martes. Mínimo 6 prendas...",
    },
  },
  food: {
    vertical: "food",
    name: "Comida al paso & Rotisería",
    shortLabel: "Gastronomía",
    badgeLabel: "Gastronomía",
    hex: "#1663A8",
    primaryBg: "bg-[#1663A8]",
    primaryHoverBg: "hover:bg-[#12518A]",
    primaryText: "text-[#1663A8]",
    primaryBorder: "border-[#1663A8]",
    primaryRing: "focus:border-[#1663A8] focus:ring-[#1663A8]",
    badgeBg: "bg-[#1663A8]/10",
    badgeText: "text-[#0C3359]",
    badgeBorder: "border-[#1663A8]/25",
    softBg: "bg-[#F0F7FF]",
    softBorder: "border-[#5AB4F5]/35",
    gradientAvatar: "from-[#0C3359] to-[#1663A8]",
    bannerGradient: "from-[#0C3359] via-[#1663A8] to-[#5AB4F5]",
    shadow: "shadow-[#1663A8]/20",
    placeholders: {
      storeName: "Ej. Rotisería Don Pepe / Hamburguesería Al Paso",
      productSearch: "Buscar por plato, combo o bebida (ej: Milanesa, Empanadas...)",
      productName: "Ej: Empanadas de Carne x12 / Milanesa con Fritas",
      categoryName: "Ej: Minutas, Empanadas, Pizzas, Bebidas...",
      supplierName: "Ej: Frigorífico Centro, Verdulería El Sol...",
      supplierContact: "Ej: Marcos Reparto, Carnicería...",
      supplierNotes: "Ej: Entregas de carne lunes y jueves antes de las 10hs...",
    },
  },
}

export function resolveBusinessVertical(industry?: string | null): BusinessVertical {
  if (!industry) return "minimarket"
  const normalized = industry.toLowerCase().trim()

  if (
    normalized.includes("ropa") ||
    normalized.includes("indumentaria") ||
    normalized.includes("calzado") ||
    normalized.includes("moda") ||
    normalized.includes("showroom") ||
    normalized.includes("clothing")
  ) {
    return "clothing"
  }

  if (
    normalized.includes("comida") ||
    normalized.includes("rotiser") ||
    normalized.includes("restauran") ||
    normalized.includes("cafeter") ||
    normalized.includes("bar") ||
    normalized.includes("takeaway") ||
    normalized.includes("take away") ||
    normalized.includes("gastronom") ||
    normalized.includes("food") ||
    normalized.includes("pizz") ||
    normalized.includes("empanad")
  ) {
    return "food"
  }

  return "minimarket"
}

export function getBusinessTheme(industry?: string | null): BusinessTheme {
  const vertical = resolveBusinessVertical(industry)
  return VERTICAL_THEMES[vertical]
}
