import Image from "next/image"
import Link from "next/link"
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Keyboard,
  Printer,
  QrCode,
  Scale,
  ShieldCheck,
  Shirt,
  Smartphone,
  Store,
  UtensilsCrossed,
  Zap,
} from "lucide-react"
import { BrandLogo } from "@/components/brand/brand-logo"

const NAV_LINKS = [
  { label: "Inicio", href: "#inicio" },
  { label: "Funcionalidades", href: "#funcionalidades" },
  { label: "Rubros", href: "#rubros" },
  { label: "Hardware", href: "#hardware" },
  { label: "Planes", href: "#planes" },
] as const

const HERO_TRUST_ITEMS = [
  "Conexión en la nube",
  "Instalable como App (PWA)",
  "Multi-caja y Multi-usuario",
] as const

const HERO_FEATURES = [
  {
    title: "Cobro Express",
    description: "Pistola USB, cámara del celular y multiplicador 3*código.",
    icon: Zap,
    iconClass: "bg-[#1663A8]/10 text-[#1663A8]",
  },
  {
    title: "Stock y Balanza (kg)",
    description: "Vendé por unidad, gramos o importe ($2.000 de maní).",
    icon: Scale,
    iconClass: "bg-[#5AB4F5]/15 text-[#1663A8]",
  },
  {
    title: "Multi-Caja Segura",
    description: "Cajas simultáneas, contador de billetes y arqueo a ciegas.",
    icon: ShieldCheck,
    iconClass: "bg-[#2E8B57]/12 text-[#2E8B57]",
  },
  {
    title: "Reportes en Tiempo Real",
    description: "Margen, ganancia neta, horas pico y exportación Excel.",
    icon: BarChart3,
    iconClass: "bg-[#0C3359]/10 text-[#0C3359]",
  },
] as const

const VERTICAL_CARDS = [
  {
    id: "minimarket",
    badge: "Alta Rotación",
    title: "Minimercado, Almacén & Kiosco",
    description:
      "Pensado para filas rápidas en horas pico: escaneo continuo con pistola USB, multiplicador 3*código, venta suelta por peso (kg o importe) y libreta de fiado.",
    icon: Store,
    accentBar: "bg-[#1663A8]",
    badgeClass: "bg-[#1663A8]/10 text-[#1663A8] border-[#1663A8]/20",
    iconBoxClass: "bg-[#1663A8]/10 text-[#1663A8]",
    checkClass: "text-[#1663A8]",
    highlights: [
      "Pistola USB + atajo 3*código sin tocar el mouse",
      "Venta fraccionada por gramos o importe exacto",
      "Cuenta corriente y libreta de fiado por cliente",
    ],
  },
  {
    id: "clothing",
    badge: "Moda & Retail",
    title: "Ropa, Calzado & Showroom",
    description:
      "Catálogo ágil de prendas con búsqueda instantánea, cobro rápido desde celular o mostrador y control prolijo de caja diaria para tu equipo.",
    icon: Shirt,
    accentBar: "bg-[#10B981]",
    badgeClass: "bg-[#10B981]/10 text-[#059669] border-[#10B981]/25",
    iconBoxClass: "bg-[#10B981]/10 text-[#059669]",
    checkClass: "text-[#10B981]",
    highlights: [
      "Catálogo visual ordenado por categorías y precios",
      "Cobro desde celular, tablet o PC en mostrador",
      "Control de caja diaria y medios de pago combinados",
    ],
  },
  {
    id: "food",
    badge: "Despacho Ágil",
    title: "Comida al paso & Rotisería",
    description:
      "Tomá pedidos en segundos y coordiná cocina y mostrador con comandas claras de No entregado / Entregado en un solo clic.",
    icon: UtensilsCrossed,
    accentBar: "bg-[#EF4444]",
    badgeClass: "bg-[#EF4444]/10 text-[#DC2626] border-[#EF4444]/25",
    iconBoxClass: "bg-[#EF4444]/10 text-[#DC2626]",
    checkClass: "text-[#EF4444]",
    highlights: [
      "Comandas en tiempo real: No entregado / Entregado",
      "Tickets térmicos claros para cocina y cliente",
      "Cierre de turno rápido al terminar el servicio",
    ],
  },
] as const

const HARDWARE_ITEMS = [
  {
    title: "Lectores USB y Bluetooth",
    detail: "Conectás tu pistola láser o inalámbrica y empezás a escanear al instante, sin drivers raros.",
    icon: QrCode,
  },
  {
    title: "Cámara del Celular",
    detail: "Escaneá códigos de barras directo desde el teléfono para cobrar o cargar stock en góndola.",
    icon: Smartphone,
  },
  {
    title: "Impresoras Térmicas 58mm / 80mm",
    detail: "Tickets prolijos, rápidos y sin tinta para mostrador, comprobantes internos y comandas.",
    icon: Printer,
  },
  {
    title: "App Instalable (PWA)",
    detail: "Funciona como aplicación nativa en Windows, Mac, Android y iOS con acceso directo en escritorio.",
    icon: Zap,
  },
] as const

const PLANS = [
  {
    name: "Básico",
    subtitle: "Para comercios que arrancan y buscan orden y velocidad.",
    priceLabel: "Ideal 1 caja",
    highlighted: false,
    ctaLabel: "Empezar prueba gratis",
    features: [
      "1 caja activa y usuarios ilimitados con roles",
      "Punto de venta express con lector USB o celular",
      "Control de stock, alertas y venta por peso (kg/$)",
      "Reportes diarios de ventas y medios de pago",
      "Instalable como App (PWA) en PC y móvil",
    ],
  },
  {
    name: "Full",
    subtitle: "Control total multi-caja, rentabilidad y gestión avanzada.",
    priceLabel: "Para comercios en crecimiento",
    highlighted: true,
    badge: "Más elegido",
    ctaLabel: "Empezar prueba gratis",
    features: [
      "Multi-caja simultánea con turnos independientes",
      "Arqueo a ciegas y contador de billetes ARS",
      "Panel en vivo de margen, ganancia neta y horas pico",
      "Exportación a Excel, proveedores y libreta de fiado",
      "Identidad por rubro (Minimercado, Ropa o Comida)",
    ],
  },
  {
    name: "A Medida",
    subtitle: "Para cadenas, múltiples sucursales o flujos específicos.",
    priceLabel: "Multi-sucursal",
    highlighted: false,
    ctaLabel: "Empezar prueba gratis",
    features: [
      "Múltiples sucursales y consolidado gerencial",
      "Acompañamiento de migración de catálogo inicial",
      "Capacitación personalizada para dueños y cajeros",
      "Soporte prioritario para operación de alto volumen",
      "Configuración adaptada a tu hardware actual",
    ],
  },
] as const

export function PuntoExpressLanding() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] flex flex-col scroll-smooth">
      {/* Sticky Single-Line Navbar */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <BrandLogo size="sm" href="#inicio" />

          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#64748B]"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="hover:text-[#0C3359] transition-colors"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <Link
              href="/login"
              className="px-3 py-2 text-sm font-semibold text-[#0C3359] hover:text-[#1663A8] transition-colors rounded-lg"
            >
              Iniciar Sesión
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 text-sm font-semibold rounded-xl bg-[#1663A8] hover:bg-[#12518A] text-white shadow-sm shadow-[#1663A8]/20 transition-colors"
            >
              Prueba Gratis
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section
          id="inicio"
          className="relative overflow-hidden bg-gradient-to-b from-[#F4F8FC] via-white to-[#F8FAFC] pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Copy */}
              <div className="lg:col-span-6 space-y-6">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1663A8]/10 border border-[#1663A8]/15 text-xs font-semibold text-[#1663A8]">
                  <span className="w-2 h-2 rounded-full bg-[#2E8B57]" />
                  Sistema POS Light Tech para comercios de LATAM
                </div>

                <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0C3359] leading-[1.08]">
                  El sistema POS más rápido y completo para tu negocio.
                </h1>

                <p className="text-base text-[#64748B] max-w-xl leading-relaxed">
                  Gestioná ventas, inventario, balanza por peso, multi-caja y
                  reportes en tiempo real. Compatible con pistolas USB, cámara
                  del celular e impresoras térmicas.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/register"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#1663A8] hover:bg-[#12518A] text-white font-semibold text-sm sm:text-base shadow-md shadow-[#1663A8]/25 transition-all"
                  >
                    Probar Demo Gratis
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <a
                    href="#planes"
                    className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-white border border-slate-300 text-[#0C3359] hover:border-[#1663A8] hover:text-[#1663A8] font-semibold text-sm sm:text-base transition-colors"
                  >
                    Ver Planes
                  </a>
                </div>

                <ul className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-2 text-sm font-medium text-[#1E293B]">
                  {HERO_TRUST_ITEMS.map((item) => (
                    <li key={item} className="inline-flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#2E8B57] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Right Hero Image */}
              <div className="lg:col-span-6">
                <div className="relative">
                  <div
                    aria-hidden="true"
                    className="absolute -inset-3 rounded-3xl bg-gradient-to-tr from-[#1663A8]/12 via-[#5AB4F5]/10 to-transparent blur-xl pointer-events-none"
                  />
                  <Image
                    src="/images/landing/hero-pos.jpg"
                    alt="Mostrador moderno operando con Punto Express POS"
                    width={1200}
                    height={675}
                    priority
                    sizes="(min-width: 1024px) 50vw, 100vw"
                    className="relative w-full h-auto rounded-2xl shadow-xl shadow-[#0C3359]/10 border border-slate-200/70"
                  />
                </div>
              </div>
            </div>

            {/* 4 Crisp White Feature Cards */}
            <div className="mt-14 lg:mt-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {HERO_FEATURES.map((feature) => {
                const Icon = feature.icon
                return (
                  <div
                    key={feature.title}
                    className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-sm hover:shadow-md hover:border-[#1663A8]/30 transition-all"
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3.5 ${feature.iconClass}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h2 className="text-base font-bold text-[#0C3359] mb-1.5">
                      {feature.title}
                    </h2>
                    <p className="text-sm text-[#64748B] leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Section 2: 3 Verticals */}
        <section id="rubros" className="py-16 sm:py-20 bg-white border-y border-slate-200/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1663A8] mb-2">
                Adaptado a tu mostrador
              </p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0C3359]">
                Un sistema, 3 rubros con identidad propia
              </h2>
              <p className="mt-3 text-base text-[#64748B]">
                Elegí tu rubro al crear la cuenta y Punto Express ajusta colores,
                accesos y flujos de trabajo a la operación real de tu negocio.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {VERTICAL_CARDS.map((vertical) => {
                const Icon = vertical.icon
                return (
                  <article
                    key={vertical.id}
                    className="relative overflow-hidden rounded-2xl bg-[#F8FAFC] border border-slate-200/90 p-6 flex flex-col justify-between hover:bg-white hover:shadow-lg hover:shadow-slate-200/60 transition-all"
                  >
                    <div
                      aria-hidden="true"
                      className={`absolute top-0 inset-x-0 h-1.5 ${vertical.accentBar}`}
                    />
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-5 pt-1">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center ${vertical.iconBoxClass}`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span
                          className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${vertical.badgeClass}`}
                        >
                          {vertical.badge}
                        </span>
                      </div>

                      <h3 className="text-xl font-bold text-[#0C3359] mb-2.5">
                        {vertical.title}
                      </h3>
                      <p className="text-sm text-[#64748B] leading-relaxed mb-5">
                        {vertical.description}
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-4 border-t border-slate-200/80">
                      {vertical.highlights.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2.5 text-sm text-[#1E293B]"
                        >
                          <Check
                            className={`w-4 h-4 mt-0.5 shrink-0 ${vertical.checkClass}`}
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* Section 3: Features & Compatible Hardware */}
        <section id="funcionalidades" className="py-16 sm:py-20 bg-[#F8FAFC]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1663A8] mb-2">
                Velocidad y control
              </p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0C3359]">
                Diseñado para cobrar rápido y cuidar cada peso
              </h2>
              <p className="mt-3 text-base text-[#64748B]">
                Menos clics en la caja, menos errores al cierre y compatibilidad
                total con los equipos que ya tenés en tu local.
              </p>
            </div>

            {/* Bento Feature Highlights */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Keyboard & Counter Speed */}
              <div className="rounded-2xl bg-white border border-slate-200/80 p-7 shadow-sm flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-[#1663A8]/10 text-[#1663A8] flex items-center justify-center">
                    <Keyboard className="w-5 h-5" />
                  </div>
                  <h3 className="text-2xl font-bold text-[#0C3359]">
                    Teclado y velocidad de mostrador
                  </h3>
                  <p className="text-sm sm:text-base text-[#64748B] leading-relaxed">
                    Operá sin levantar las manos del teclado: usá{" "}
                    <kbd className="px-1.5 py-0.5 text-xs font-semibold rounded bg-slate-100 border border-slate-300 text-[#0C3359]">
                      Enter
                    </kbd>{" "}
                    para saltar entre campos, multiplicá cantidades al instante
                    con{" "}
                    <code className="px-1.5 py-0.5 text-xs font-semibold rounded bg-[#1663A8]/10 text-[#1663A8]">
                      3*código
                    </code>
                    , buscá productos en milisegundos e imprimí tickets térmicos
                    al cerrar la venta.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3.5">
                    <p className="text-xs font-semibold text-[#1663A8]">
                      Multiplicador
                    </p>
                    <p className="text-sm font-bold text-[#0C3359] mt-0.5">
                      3*779089500
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3.5">
                    <p className="text-xs font-semibold text-[#1663A8]">
                      Flujo sin mouse
                    </p>
                    <p className="text-sm font-bold text-[#0C3359] mt-0.5">
                      Salto con Enter
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3.5">
                    <p className="text-xs font-semibold text-[#1663A8]">
                      Comprobante
                    </p>
                    <p className="text-sm font-bold text-[#0C3359] mt-0.5">
                      Ticket térmico
                    </p>
                  </div>
                </div>
              </div>

              {/* Anti-Fraud Cash Register Control */}
              <div className="rounded-2xl bg-white border border-slate-200/80 p-7 shadow-sm flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-[#2E8B57]/12 text-[#2E8B57] flex items-center justify-center">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <h3 className="text-2xl font-bold text-[#0C3359]">
                    Control antifraude en caja
                  </h3>
                  <p className="text-sm sm:text-base text-[#64748B] leading-relaxed">
                    Cerrá turnos con precisión milimétrica gracias al contador de
                    billetes ARS (de{" "}
                    <span className="font-semibold text-[#0C3359]">$20.000</span>{" "}
                    a{" "}
                    <span className="font-semibold text-[#0C3359]">$100</span>),
                    arqueo a ciegas para cajeros y panel multi-caja en tiempo
                    real para dueños.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3.5">
                    <p className="text-xs font-semibold text-[#2E8B57]">
                      Billetes ARS
                    </p>
                    <p className="text-sm font-bold text-[#0C3359] mt-0.5">
                      $20.000 a $100
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3.5">
                    <p className="text-xs font-semibold text-[#2E8B57]">
                      Cajeros
                    </p>
                    <p className="text-sm font-bold text-[#0C3359] mt-0.5">
                      Arqueo a ciegas
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-3.5">
                    <p className="text-xs font-semibold text-[#2E8B57]">
                      Dueños
                    </p>
                    <p className="text-sm font-bold text-[#0C3359] mt-0.5">
                      Panel multi-caja
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Hardware Block */}
            <div
              id="hardware"
              className="scroll-mt-24 rounded-2xl bg-white border border-slate-200/80 p-7 sm:p-8 shadow-sm"
            >
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-7">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#1663A8] mb-1.5">
                    Hardware 100% compatible
                  </p>
                  <h3 className="text-2xl sm:text-3xl font-extrabold text-[#0C3359]">
                    Usá tus equipos actuales sin compras forzadas
                  </h3>
                </div>
                <span className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-full bg-[#2E8B57]/10 text-[#2E8B57] w-fit">
                  <CheckCircle2 className="w-4 h-4" />
                  Windows · Mac · Android · iOS
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {HARDWARE_ITEMS.map((item) => {
                  const Icon = item.icon
                  return (
                    <div
                      key={item.title}
                      className="rounded-xl bg-[#F8FAFC] border border-slate-200/70 p-5"
                    >
                      <div className="w-10 h-10 rounded-lg bg-[#1663A8]/10 text-[#1663A8] flex items-center justify-center mb-3.5">
                        <Icon className="w-5 h-5" />
                      </div>
                      <h4 className="text-sm font-bold text-[#0C3359] mb-1.5">
                        {item.title}
                      </h4>
                      <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Transparent Plans */}
        <section
          id="planes"
          className="scroll-mt-20 py-16 sm:py-20 bg-white border-t border-slate-200/80"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <p className="text-xs font-bold uppercase tracking-wider text-[#1663A8] mb-2">
                Planes transparentes
              </p>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0C3359]">
                Elegí el plan que acompaña tu crecimiento
              </h2>
              <p className="mt-3 text-base text-[#64748B]">
                Probá Punto Express hoy mismo sin tarjeta ni instalaciones
                complejas.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`relative rounded-2xl p-7 flex flex-col justify-between transition-all ${
                    plan.highlighted
                      ? "bg-white border-2 border-[#1663A8] shadow-xl shadow-[#1663A8]/10"
                      : "bg-[#F8FAFC] border border-slate-200/90"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h3 className="text-xl font-extrabold text-[#0C3359]">
                        {plan.name}
                      </h3>
                      {"badge" in plan && plan.badge ? (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#1663A8] text-white">
                          {plan.badge}
                        </span>
                      ) : null}
                    </div>

                    <p className="text-sm text-[#64748B] mb-5">
                      {plan.subtitle}
                    </p>

                    <div className="pb-5 mb-5 border-b border-slate-200/80">
                      <span className="text-sm font-bold text-[#1663A8]">
                        {plan.priceLabel}
                      </span>
                    </div>

                    <ul className="space-y-3 mb-8">
                      {plan.features.map((feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-2.5 text-sm text-[#1E293B]"
                        >
                          <CheckCircle2 className="w-4 h-4 mt-0.5 text-[#2E8B57] shrink-0" />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href="/register"
                    className={`w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm transition-colors ${
                      plan.highlighted
                        ? "bg-[#1663A8] hover:bg-[#12518A] text-white shadow-md shadow-[#1663A8]/20"
                        : "bg-white border border-slate-300 text-[#0C3359] hover:border-[#1663A8] hover:text-[#1663A8]"
                    }`}
                  >
                    {plan.ctaLabel}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 5: Final Conversion Funnel Banner */}
        <section className="py-16 sm:py-20 bg-[#F8FAFC]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0C3359] via-[#1663A8] to-[#12518A] px-6 py-12 sm:px-12 sm:py-16 text-white shadow-xl shadow-[#0C3359]/15">
              <div
                aria-hidden="true"
                className="absolute -right-12 -top-12 w-64 h-64 rounded-full bg-[#5AB4F5]/20 blur-3xl pointer-events-none"
              />
              <div
                aria-hidden="true"
                className="absolute -left-10 -bottom-16 w-56 h-56 rounded-full bg-white/10 blur-3xl pointer-events-none"
              />

              <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
                <div className="max-w-2xl space-y-3">
                  <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                    Empezá a cobrar más rápido hoy mismo
                  </h2>
                  <p className="text-base text-white/85">
                    Creá tu cuenta en menos de un minuto, elegí tu rubro y probá
                    Punto Express desde tu computadora o celular.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <Link
                    href="/register"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white text-[#0C3359] hover:bg-slate-100 font-bold text-sm sm:text-base shadow-md transition-colors"
                  >
                    Crear cuenta gratis
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex items-center justify-center px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm sm:text-base transition-colors"
                  >
                    Ya tengo cuenta
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-200/80 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <BrandLogo size="sm" href="#inicio" />

          <div className="flex items-center gap-6 text-sm font-medium text-[#64748B]">
            <Link href="/login" className="hover:text-[#0C3359] transition-colors">
              Iniciar Sesión
            </Link>
            <Link href="/register" className="hover:text-[#0C3359] transition-colors">
              Crear Cuenta
            </Link>
          </div>

          <p className="text-xs text-[#64748B]">
            © 2026 Punto Express. Todos los derechos reservados.
          </p>
        </div>
      </footer>
    </div>
  )
}
