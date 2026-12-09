"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Search, X, Plus, Minus, CreditCard, Banknote, ArrowLeftRight, CheckCircle, CloudOff, BadgePercent } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Tables } from "@/lib/supabase/types";
import { formatMoney, cn } from "@/lib/utils";
import { registrarBoleta, type RegistrarBoletaArgs } from "@/app/actions/ventas";
import { conTimeout, encolarVenta, nuevoId } from "@/lib/cola-ventas";
import { aplicarPromociones, describirPromo, promosDeProducto, type Promo } from "@/lib/promociones";
import { PromoTag } from "@/components/promociones/PromoTag";

// Si el servidor no responde en este tiempo, la venta se guarda en el celular.
// Reenviarla es seguro: lleva su propio id y la base no la duplica.
const ESPERA_MS = 15_000;

type Origen = "vitrina" | "popup";

type ProductoConExpositor = Tables<"productos"> & {
  expositor_nombre: string;
  /** Solo en pop-ups: si el producto es del evento o se trajo de la Vitrina */
  origen?: Origen | null;
};

function OrigenTag({ origen }: { origen: Origen }) {
  return (
    <span
      className={cn(
        "inline-block text-[11px] leading-4 font-semibold uppercase tracking-wide px-1.5 rounded",
        origen === "vitrina" ? "bg-cream-200 text-ink" : "bg-rose-50 text-rose-800"
      )}
    >
      {origen === "vitrina" ? "Vitrina" : "Pop-up"}
    </span>
  );
}

interface CartItem {
  productoId: string;
  expositorId: string;
  descripcion: string;
  expositorNombre: string;
  origen: Origen | null;
  pvp: number;
  margenMarca: number;
  margenDominga: number;
  cantidad: number;
}

interface Props {
  eventoId: string;
  productos: ProductoConExpositor[];
  /** Promos encendidas de las marcas que se venden aquí; las fechas y días se revisan al calcular */
  promos: Promo[];
}

const METODOS_PAGO = [
  { value: "efectivo", label: "Efectivo", icon: Banknote },
  { value: "tarjeta", label: "Tarjeta", icon: CreditCard },
  { value: "transferencia", label: "Transferencia", icon: ArrowLeftRight },
] as const;

export function BoletaBuilder({ eventoId, productos: initialProductos, promos }: Props) {
  const router = useRouter();
  const [vendidos, setVendidos] = useState<Map<string, number>>(
    () => new Map(initialProductos.map((p) => [p.id, p.vendidos]))
  );
  const [cart, setCart] = useState<CartItem[]>([]);
  const [query, setQuery] = useState("");
  const [metodoPago, setMetodoPago] = useState<string>("efectivo");
  const [comprobante, setComprobante] = useState("");
  const [pideFactura, setPideFactura] = useState(false);
  const [facturaId, setFacturaId] = useState("");
  const [facturaRazon, setFacturaRazon] = useState("");
  const [facturaEmail, setFacturaEmail] = useState("");
  const [facturaDir, setFacturaDir] = useState("");
  const [facturaTel, setFacturaTel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successBoletaId, setSuccessBoletaId] = useState<string | null>(null);
  const [guardadaSinConexion, setGuardadaSinConexion] = useState(false);

  // Realtime: sync vendidos when other devices sell
  useEffect(() => {
    const supabase = createClient();
    const productIds = new Set(initialProductos.map((p) => p.id));

    const channel = supabase
      .channel(`stock-${eventoId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "productos" },
        (payload) => {
          const updated = payload.new as Tables<"productos">;
          if (productIds.has(updated.id)) {
            setVendidos((prev) => new Map(prev).set(updated.id, updated.vendidos));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [eventoId, initialProductos]);

  const disponibleFor = useCallback(
    (producto: ProductoConExpositor) =>
      producto.cantidad - (vendidos.get(producto.id) ?? producto.vendidos),
    [vendidos]
  );

  const filteredProductos = query.trim()
    ? initialProductos.filter(
        (p) =>
          p.descripcion.toLowerCase().includes(query.toLowerCase()) ||
          (p.codigo ?? "").toLowerCase().includes(query.toLowerCase()) ||
          p.expositor_nombre.toLowerCase().includes(query.toLowerCase()) ||
          (p.origen === "vitrina" && "vitrina".includes(query.trim().toLowerCase()))
      )
    : initialProductos.filter((p) => disponibleFor(p) > 0);

  function addToCart(p: ProductoConExpositor) {
    const disp = disponibleFor(p);
    if (disp <= 0) return;
    setCart((prev) => {
      const existing = prev.find((i) => i.productoId === p.id);
      if (existing) {
        if (existing.cantidad >= disp) return prev;
        return prev.map((i) =>
          i.productoId === p.id ? { ...i, cantidad: i.cantidad + 1 } : i
        );
      }
      return [
        ...prev,
        {
          productoId: p.id,
          expositorId: p.expositor_id,
          descripcion: p.descripcion,
          expositorNombre: p.expositor_nombre,
          origen: p.origen ?? null,
          pvp: p.pvp,
          margenMarca: p.margen_marca ?? 0,
          margenDominga: p.margen_dominga ?? 0,
          cantidad: 1,
        },
      ];
    });
    setQuery("");
  }

  function updateCartQty(productoId: string, delta: number) {
    setCart((prev) => {
      const item = prev.find((i) => i.productoId === productoId);
      if (!item) return prev;
      const producto = initialProductos.find((p) => p.id === productoId);
      const disp = producto ? disponibleFor(producto) : item.cantidad;
      const newQty = item.cantidad + delta;
      if (newQty <= 0) return prev.filter((i) => i.productoId !== productoId);
      if (newQty > disp) return prev;
      return prev.map((i) =>
        i.productoId === productoId ? { ...i, cantidad: newQty } : i
      );
    });
  }

  function removeFromCart(productoId: string) {
    setCart((prev) => prev.filter((i) => i.productoId !== productoId));
  }

  const calculo = aplicarPromociones(
    cart.map((i) => ({ productoId: i.productoId, expositorId: i.expositorId, pvp: i.pvp, cantidad: i.cantidad })),
    promos
  );
  const totalPvp = calculo.total;
  // Vista previa: con descuento, la comisión se calcula sobre lo cobrado (igual que la base)
  const totalDominga = cart.reduce((acc, item, idx) => {
    const linea = calculo.lineas[idx];
    if (!linea || linea.descuento === 0 || item.pvp === 0) return acc + item.margenDominga * item.cantidad;
    return acc + Math.round(linea.total * (item.margenDominga / item.pvp) * 100) / 100;
  }, 0);

  // Promos de las marcas del carrito, para avisar a la vendedora aunque todavía no apliquen
  const promosEnCarrito = Array.from(
    new Map(
      cart.flatMap((i) => promosDeProducto(promos, i.productoId, i.expositorId)).map((p) => [p.id, p])
    ).values()
  );
  const promosAplicadas = new Set(
    calculo.lineas.filter((l) => l.descuento > 0).map((l) => l.promocionId)
  );

  function limpiarFormulario() {
    // Descuento optimista del stock que se acaba de vender
    setVendidos((prev) => {
      const next = new Map(prev);
      cart.forEach((item) => {
        const current = next.get(item.productoId) ?? 0;
        next.set(item.productoId, current + item.cantidad);
      });
      return next;
    });
    setCart([]);
    setComprobante("");
    setPideFactura(false);
    setFacturaId("");
    setFacturaRazon("");
    setFacturaEmail("");
    setFacturaDir("");
    setFacturaTel("");
  }

  function guardarEnCelular(args: RegistrarBoletaArgs, id: string) {
    const creadaAt = new Date().toISOString();
    encolarVenta({
      id,
      eventoId,
      args: { ...args, fecha: creadaAt },
      resumen: {
        items: cart.map((i) => ({ descripcion: i.descripcion, cantidad: i.cantidad, pvp: i.pvp })),
        total: Math.round(totalPvp * 100) / 100,
        descuento: calculo.totalDescuento,
        metodo: metodoPago,
      },
      creadaAt,
      intentos: 1,
      estado: "pendiente",
    });
    limpiarFormulario();
    setGuardadaSinConexion(true);
    setSuccessBoletaId(id);
  }

  async function handleSubmit() {
    if (cart.length === 0 || submitting) return;
    setError(null);
    setSubmitting(true);

    const id = nuevoId();
    const args: RegistrarBoletaArgs = {
      eventoId,
      metodoPago,
      cliente: pideFactura ? (facturaRazon || null) : null,
      pideFactura,
      clienteIdentificacion: pideFactura ? (facturaId || null) : null,
      clienteRazonSocial: pideFactura ? (facturaRazon || null) : null,
      clienteEmail: pideFactura ? (facturaEmail || null) : null,
      clienteDireccion: pideFactura ? (facturaDir || null) : null,
      clienteTelefono: pideFactura ? (facturaTel || null) : null,
      items: cart.map((i, idx) => {
        const linea = calculo.lineas[idx];
        return {
          producto_id: i.productoId,
          cantidad: i.cantidad,
          descuento: linea?.descuento ?? 0,
          promocion_id: linea && linea.descuento > 0 ? linea.promocionId : null,
        };
      }),
      comprobante: metodoPago === "transferencia" ? comprobante.trim() || null : null,
      id,
    };

    try {
      if (!navigator.onLine) {
        guardarEnCelular(args, id);
        return;
      }
      const result = await conTimeout(registrarBoleta(args), ESPERA_MS);
      if ("error" in result) {
        if (result.reintentable) {
          guardarEnCelular(args, id);
          return;
        }
        setError(result.error);
        // Trae las promos actuales; el carrito se conserva y el total se recalcula
        if (/promoci/i.test(result.error)) router.refresh();
        if (/stock/i.test(result.error)) {
          // Vuelve al stock que trajo la página; el realtime corrige si hubo cambios
          setVendidos((prev) => {
            const next = new Map(prev);
            cart.forEach((item) => {
              const p = initialProductos.find((x) => x.id === item.productoId);
              if (p) next.set(p.id, p.vendidos);
            });
            return next;
          });
        }
        return;
      }
      limpiarFormulario();
      setGuardadaSinConexion(false);
      setSuccessBoletaId(result.boletaId);
    } catch {
      // Sin respuesta (red caída, tiempo agotado o la app se actualizó): se
      // guarda en el celular y el sincronizador la reenvía con el mismo id
      guardarEnCelular(args, id);
    } finally {
      setSubmitting(false);
    }
  }

  if (successBoletaId && guardadaSinConexion) {
    return (
      <div className="card text-center py-10" role="status">
        <CloudOff className="w-12 h-12 text-amber-700 mx-auto mb-3" aria-hidden />
        <h2 className="text-xl mb-1">Venta guardada en este celular</h2>
        <p className="text-sm text-ink-muted mb-1 max-w-sm mx-auto">
          No hubo respuesta del servidor. Se enviará sola cuando vuelva la conexión; puedes seguir vendiendo.
        </p>
        <p className="text-sm text-ink-muted mb-4">Boleta #{successBoletaId.slice(-6).toUpperCase()}</p>
        <button
          className="btn-primary"
          onClick={() => {
            setSuccessBoletaId(null);
            setGuardadaSinConexion(false);
          }}
        >
          Nueva venta
        </button>
      </div>
    );
  }

  if (successBoletaId) {
    return (
      <div className="card text-center py-10">
        <CheckCircle className="w-12 h-12 text-emerald-700 mx-auto mb-3" />
        <h2 className="text-xl mb-1">¡Venta registrada!</h2>
        <p className="text-sm text-ink-muted mb-4">Boleta #{successBoletaId.slice(-6).toUpperCase()}</p>
        <button className="btn-primary" onClick={() => setSuccessBoletaId(null)}>
          Nueva venta
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Product search */}
      <div className="card">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle w-4 h-4" aria-hidden />
          <input
            type="search"
            aria-label="Buscar producto"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input pl-9 pr-11"
            placeholder="Buscar por nombre o código"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              aria-label="Borrar búsqueda"
              className="btn-icon absolute right-0 top-1/2 -translate-y-1/2"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {(query || filteredProductos.length > 0) && (
          <div className="mt-3 space-y-1 max-h-72 overflow-y-auto">
            {filteredProductos.length === 0 ? (
              <p className="text-sm text-ink-muted text-center py-3">
                {query ? "Sin resultados" : "No hay productos disponibles"}
              </p>
            ) : (
              filteredProductos.map((p) => {
                const disp = disponibleFor(p);
                const inCart = cart.find((i) => i.productoId === p.id);
                const outOfStock = disp <= 0;
                return (
                  <button
                    key={p.id}
                    disabled={outOfStock}
                    onClick={() => addToCart(p)}
                    className={cn(
                      "w-full flex items-center justify-between min-h-touch px-3 py-2.5 rounded text-left text-sm transition-colors",
                      outOfStock
                        ? "opacity-40 cursor-not-allowed"
                        : "hover:bg-cream-100"
                    )}
                  >
                    <div className="min-w-0">
                      <p className="font-medium">{p.descripcion}</p>
                      <p className="text-xs text-ink-muted flex flex-wrap items-center gap-1.5">
                        {p.expositor_nombre}
                        {p.origen && <OrigenTag origen={p.origen} />}
                      </p>
                      {promosDeProducto(promos, p.id, p.expositor_id).map((pr) => (
                        <PromoTag key={pr.id} texto={pr.nombre} className="mt-1 mr-1" />
                      ))}
                    </div>
                    <div className="text-right shrink-0 ml-3">
                      <p className="font-semibold">{formatMoney(p.pvp)}</p>
                      <p className={cn("text-xs", outOfStock ? "text-rose-700" : "text-ink-muted")}>
                        {outOfStock ? "Sin stock" : `${disp} disp.`}
                        {inCart ? ` · ${inCart.cantidad} en boleta` : ""}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Cart */}
      {cart.length > 0 && (
        <div className="card space-y-3">
          <h3 className="font-sans font-semibold text-sm text-ink-muted uppercase tracking-wide">
            Boleta — {cart.length} {cart.length === 1 ? "ítem" : "ítems"}
          </h3>

          {cart.map((item, idx) => {
            const linea = calculo.lineas[idx];
            const conDescuento = !!linea && linea.descuento > 0;
            return (
            <div key={item.productoId} className="flex flex-wrap items-center gap-x-2 gap-y-1 pb-3 border-b border-line last:border-0 last:pb-0">
              <div className="basis-full min-w-0">
                <p className="text-sm font-medium break-words">{item.descripcion}</p>
                <p className="text-xs text-ink-muted flex flex-wrap items-center gap-1.5">
                  {item.expositorNombre}
                  {item.origen && <OrigenTag origen={item.origen} />}
                </p>
                {conDescuento && (
                  <p className="text-xs text-rose-800 mt-0.5">
                    {linea.promocionNombre}: −{formatMoney(linea.descuento)}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => updateCartQty(item.productoId, -1)}
                  aria-label={`Quitar una unidad de ${item.descripcion}`}
                  className="btn-secondary min-w-touch px-0"
                >
                  <Minus size={16} />
                </button>
                <span className="w-6 text-center text-sm font-semibold" aria-live="polite">
                  {item.cantidad}
                </span>
                <button
                  onClick={() => updateCartQty(item.productoId, 1)}
                  aria-label={`Agregar una unidad de ${item.descripcion}`}
                  className="btn-secondary min-w-touch px-0"
                >
                  <Plus size={16} />
                </button>
              </div>
              <p className="flex-1 text-right text-sm tabular-nums">
                {conDescuento && (
                  <span className="block text-xs text-ink-muted line-through">
                    {formatMoney(linea.lista)}
                  </span>
                )}
                <span className="font-semibold">{formatMoney(linea?.total ?? item.pvp * item.cantidad)}</span>
              </p>
              <button
                onClick={() => removeFromCart(item.productoId)}
                aria-label={`Sacar ${item.descripcion} de la boleta`}
                className="btn-icon -mr-2 hover:text-rose-700"
              >
                <X size={16} />
              </button>
            </div>
            );
          })}

          {promosEnCarrito.length > 0 && (
            <ul className="space-y-1.5" aria-label="Promociones de las marcas del carrito">
              {promosEnCarrito.map((p) => {
                const aplicada = promosAplicadas.has(p.id);
                return (
                  <li
                    key={p.id}
                    className={cn(
                      "flex items-start gap-2 rounded px-3 py-2 text-sm",
                      aplicada ? "bg-emerald-50 text-emerald-900" : "bg-rose-50 text-rose-900"
                    )}
                  >
                    <BadgePercent className="w-4 h-4 mt-0.5 shrink-0" aria-hidden />
                    <span>
                      {aplicada ? "Promo aplicada" : "Esta marca tiene promo"}: <strong>{p.nombre}</strong>
                      {p.nombre !== describirPromo(p) && ` (${describirPromo(p)})`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {calculo.totalDescuento > 0 && (
            <div className="pt-2 border-t border-line space-y-1 text-sm">
              <div className="flex justify-between text-ink-muted">
                <span>Precio normal</span>
                <span className="tabular-nums">{formatMoney(calculo.totalLista)}</span>
              </div>
              <div className="flex justify-between text-rose-800">
                <span>Descuentos</span>
                <span className="tabular-nums">−{formatMoney(calculo.totalDescuento)}</span>
              </div>
            </div>
          )}
          <div className="pt-2 border-t border-line flex justify-between font-semibold">
            <span>{calculo.totalDescuento > 0 ? "Total a cobrar" : "Total"}</span>
            <span className="tabular-nums">{formatMoney(totalPvp)}</span>
          </div>
          <div className="flex justify-between text-xs text-ink-muted">
            <span>Comisión Dominga</span>
            <span>{formatMoney(totalDominga)}</span>
          </div>
        </div>
      )}

      {/* Payment method */}
      {cart.length > 0 && (
        <div className="card space-y-4">
          <div>
            <p className="label mb-2" id="metodo-pago-label">Método de pago</p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="metodo-pago-label">
              {METODOS_PAGO.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  onClick={() => setMetodoPago(value)}
                  aria-pressed={metodoPago === value}
                  className={cn(
                    "flex-col sm:flex-row gap-1 px-1 py-2 text-sm",
                    metodoPago === value ? "btn-primary" : "btn-secondary"
                  )}
                >
                  <Icon size={16} aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {metodoPago === "transferencia" && (
            <div>
              <label className="label" htmlFor="f-comprobante">
                N.º de comprobante <span className="font-normal text-ink-muted">(opcional)</span>
              </label>
              <input
                id="f-comprobante"
                value={comprobante}
                onChange={(e) => setComprobante(e.target.value)}
                maxLength={60}
                autoComplete="off"
                className="input mt-1"
                placeholder="Ej. 123456789"
              />
              <p className="text-xs text-ink-muted mt-1">
                Ayuda a encontrarla en el banco al verificar.
              </p>
            </div>
          )}

          <div>
            <label className="flex items-center gap-3 min-h-touch cursor-pointer">
              <input
                type="checkbox"
                checked={pideFactura}
                onChange={(e) => setPideFactura(e.target.checked)}
                className="h-5 w-5 rounded border-line-strong accent-rose-700"
              />
              <span className="text-sm">El cliente pide datos para factura</span>
            </label>
          </div>

          {pideFactura && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="f-facturaId">RUC / Cédula</label>
                  <input
                    id="f-facturaId"
                    inputMode="numeric"
                    value={facturaId}
                    onChange={(e) => setFacturaId(e.target.value)}
                    className="input mt-1"
                    placeholder="0991234567001"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="f-facturaRazon">Razón social</label>
                  <input
                    id="f-facturaRazon"
                    value={facturaRazon}
                    onChange={(e) => setFacturaRazon(e.target.value)}
                    className="input mt-1"
                    placeholder="Nombre o empresa"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="f-facturaEmail">Email</label>
                  <input
                    id="f-facturaEmail"
                    type="email"
                    value={facturaEmail}
                    onChange={(e) => setFacturaEmail(e.target.value)}
                    className="input mt-1"
                    placeholder="correo@ejemplo.com"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="f-facturaTel">Teléfono</label>
                  <input
                    id="f-facturaTel"
                    type="tel"
                    value={facturaTel}
                    onChange={(e) => setFacturaTel(e.target.value)}
                    className="input mt-1"
                    placeholder="09..."
                  />
                </div>
              </div>
              <div>
                <label className="label" htmlFor="f-facturaDir">Dirección</label>
                <input
                  id="f-facturaDir"
                  value={facturaDir}
                  onChange={(e) => setFacturaDir(e.target.value)}
                  className="input mt-1"
                  placeholder="Av. Principal 123"
                />
              </div>
            </div>
          )}

          {error && (
            <p className="alert-error" role="alert">{error}</p>
          )}

          <button
            onClick={handleSubmit}
            disabled={submitting || cart.length === 0}
            className="btn-primary w-full min-h-[52px] text-base"
          >
            {submitting ? "Registrando…" : `Confirmar venta · ${formatMoney(totalPvp)}`}
          </button>
        </div>
      )}

      {cart.length === 0 && (
        <p className="text-center text-sm text-ink-muted py-8">
          Busca un producto para comenzar la boleta.
        </p>
      )}
    </div>
  );
}
