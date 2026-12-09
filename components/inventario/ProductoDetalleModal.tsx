"use client";

import { useEffect, useRef, useState } from "react";
import { X, ImageOff, Loader2, ArrowRight } from "lucide-react";
import { Tables } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/client";
import { formatMoney, cn } from "@/lib/utils";
import { PromoTag } from "@/components/promociones/PromoTag";
import { describirPromo, describirVigencia, promoVigente, type Promo } from "@/lib/promociones";
import { margenPropio, textoMargen } from "@/lib/productos-propios";

type Producto = Tables<"productos">;
type Expositor = Pick<Tables<"expositores">, "nombre" | "comision_dominga" | "tiene_iva"> & { propio?: boolean };

type VentaProducto = {
  id: string;
  cantidad: number;
  pvp_unitario: number;
  boletas: { fecha: string; estado: string; metodo_pago: string };
};

type CambioPrecio = {
  id: string;
  pvp_anterior: number;
  pvp_nuevo: number;
  cambiado_at: string;
  profiles: { nombre: string } | null;
};

type CambioCosto = {
  id: string;
  costo_anterior: number | null;
  costo_nuevo: number | null;
  cambiado_at: string;
  profiles: { nombre: string } | null;
};

type PrecioVendido = { pvp: number; unidades: number; desde: string; hasta: string };

const METODO_LABEL: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

function fechaHora(iso: string) {
  return new Intl.DateTimeFormat("es-EC", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "America/Guayaquil",
  }).format(new Date(iso));
}

// Precios distintos a los que se vendió el producto, del más reciente al más antiguo.
// Es el historial que se puede reconstruir con los datos actuales: cada venta guarda su PVP.
function preciosVendidos(ventas: VentaProducto[]): PrecioVendido[] {
  const map = new Map<number, PrecioVendido>();
  for (const v of ventas) {
    if (v.boletas.estado !== "activa") continue;
    const f = v.boletas.fecha;
    const actual = map.get(v.pvp_unitario);
    if (!actual) {
      map.set(v.pvp_unitario, { pvp: v.pvp_unitario, unidades: v.cantidad, desde: f, hasta: f });
    } else {
      actual.unidades += v.cantidad;
      if (f < actual.desde) actual.desde = f;
      if (f > actual.hasta) actual.hasta = f;
    }
  }
  return [...map.values()].sort((a, b) => (a.hasta < b.hasta ? 1 : -1));
}

export function ProductoDetalleModal({
  producto,
  expositor,
  promos = [],
  onClose,
}: {
  producto: Producto;
  expositor: Expositor | null;
  promos?: Promo[];
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [ventas, setVentas] = useState<VentaProducto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cambios, setCambios] = useState<CambioPrecio[] | null>(null);
  const [errorCambios, setErrorCambios] = useState(false);
  const propio = !!expositor?.propio;
  const margen = propio ? margenPropio(producto.pvp, producto.costo_unitario) : null;
  const [costos, setCostos] = useState<CambioCosto[] | null>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    let cancelado = false;
    createClient()
      .from("ventas")
      .select("id, cantidad, pvp_unitario, boletas!inner(fecha, estado, metodo_pago)")
      .eq("producto_id", producto.id)
      .order("created_at", { ascending: false })
      .limit(50)
      .then(({ data, error }) => {
        if (cancelado) return;
        if (error) setError("No se pudieron cargar las ventas de este producto.");
        else setVentas((data ?? []) as unknown as VentaProducto[]);
      });
    return () => {
      cancelado = true;
    };
  }, [producto.id]);

  useEffect(() => {
    let cancelado = false;
    createClient()
      .from("producto_precios")
      .select("id, pvp_anterior, pvp_nuevo, cambiado_at, profiles(nombre)")
      .eq("producto_id", producto.id)
      .order("cambiado_at", { ascending: false })
      .limit(20)
      .then(({ data, error }) => {
        if (cancelado) return;
        if (error) setErrorCambios(true);
        else setCambios(data ?? []);
      });
    return () => {
      cancelado = true;
    };
  }, [producto.id]);

  useEffect(() => {
    if (!propio) return;
    let cancelado = false;
    createClient()
      .from("producto_costos")
      .select("id, costo_anterior, costo_nuevo, cambiado_at, profiles(nombre)")
      .eq("producto_id", producto.id)
      .order("cambiado_at", { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (!cancelado) setCostos(data ?? []);
      });
    return () => {
      cancelado = true;
    };
  }, [producto.id, propio]);

  const disponibles = producto.cantidad - producto.vendidos;
  const precios = ventas ? preciosVendidos(ventas) : [];

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      aria-labelledby="producto-detalle-titulo"
      className="modal max-w-lg"
    >
      <div className="flex flex-col min-h-0 flex-1 overflow-hidden rounded-2xl">
        <div className="modal-header">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">
              {expositor?.nombre ?? "Marca"}
            </p>
            <h2 id="producto-detalle-titulo" className="text-lg leading-snug break-words">
              {producto.descripcion}
            </h2>
            {producto.codigo && <p className="text-sm text-ink-muted">{producto.codigo}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="btn-icon -mr-2 shrink-0">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body space-y-5">
          <div className="flex gap-4 items-start">
            <div
              className="w-24 h-24 shrink-0 rounded-lg bg-cream-100 border-hairline flex flex-col items-center justify-center text-ink-subtle"
              aria-label="Producto sin foto"
              role="img"
            >
              <ImageOff size={22} aria-hidden />
              <span className="text-xs mt-1">Sin foto</span>
            </div>
            <div>
              <p className="text-sm text-ink-muted">Precio (PVP)</p>
              <p className="text-3xl font-semibold tabular-nums">{formatMoney(producto.pvp)}</p>
              {expositor?.tiene_iva && (
                <p className="text-sm text-ink-muted mt-1">
                  Incluye IVA de {formatMoney(producto.iva_unitario)}
                </p>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Stock cargado" value={producto.cantidad} />
            <Stat label="Vendidos" value={producto.vendidos} />
            <Stat
              label="Disponibles"
              value={disponibles}
              tone={disponibles === 0 ? "agotado" : disponibles < 3 ? "bajo" : undefined}
            />
          </dl>

          {propio && (
            <section aria-labelledby="costo-titulo">
              <h3 id="costo-titulo" className="text-sm font-sans font-semibold mb-2">
                Producto propio
              </h3>
              <dl className="text-sm space-y-1.5">
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Costo unitario</dt>
                  <dd className="font-medium tabular-nums">
                    {producto.costo_unitario == null ? "Sin registrar" : formatMoney(producto.costo_unitario)}
                  </dd>
                </div>
                {margen && (
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Ganancia por unidad</dt>
                    <dd className={cn("font-medium tabular-nums", margen.monto < 0 ? "text-rose-700" : "text-emerald-800")}>
                      {textoMargen(margen)}
                    </dd>
                  </div>
                )}
              </dl>
              {costos !== null && costos.length > 0 && (
                <>
                  <h4 className="text-xs font-sans font-semibold text-ink-muted mt-3 mb-1">Cambios de costo</h4>
                  <ul className="text-sm divide-y divide-line border-y border-line">
                    {costos.map((c) => (
                      <li key={c.id} className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 py-2">
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <span className="text-ink-muted line-through">
                            {c.costo_anterior == null ? "sin costo" : formatMoney(c.costo_anterior)}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-ink-subtle" aria-label="cambió a" />
                          <span className="font-medium">
                            {c.costo_nuevo == null ? "sin costo" : formatMoney(c.costo_nuevo)}
                          </span>
                        </span>
                        <span className="text-ink-muted text-right">
                          {fechaHora(c.cambiado_at)} · {c.profiles?.nombre ?? "—"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          {!propio && producto.margen_marca != null && (
            <section aria-labelledby="reparto-titulo">
              <h3 id="reparto-titulo" className="text-sm font-sans font-semibold mb-2">
                Reparto por unidad
              </h3>
              <dl className="text-sm space-y-1.5">
                <div className="flex justify-between">
                  <dt className="text-ink-muted">
                    Dominga{expositor ? ` (${expositor.comision_dominga}%)` : ""}
                  </dt>
                  <dd className="font-medium text-rose-700 tabular-nums">
                    {formatMoney(producto.margen_dominga)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Marca</dt>
                  <dd className="font-medium tabular-nums">{formatMoney(producto.margen_marca)}</dd>
                </div>
              </dl>
            </section>
          )}

          {promos.length > 0 && (
            <section aria-labelledby="promos-titulo">
              <h3 id="promos-titulo" className="text-sm font-sans font-semibold mb-2">
                Promociones
              </h3>
              <ul className="space-y-2">
                {promos.map((p) => {
                  const vigencia = describirVigencia(p);
                  const hoy = promoVigente(p);
                  return (
                    <li key={p.id} className="text-sm">
                      <PromoTag texto={p.nombre} apagada={!hoy} />
                      <p className="text-ink-muted mt-0.5">
                        {describirPromo(p)}
                        {vigencia ? ` · ${vigencia}` : ""}
                        {hoy ? "" : " · hoy no aplica"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section aria-labelledby="cambios-titulo">
            <h3 id="cambios-titulo" className="text-sm font-sans font-semibold mb-2">
              Cambios de precio
            </h3>
            {cambios === null && !errorCambios && <Cargando />}
            {errorCambios && (
              <p className="alert-error" role="alert">No se pudo cargar el historial de precios.</p>
            )}
            {cambios !== null && cambios.length === 0 && (
              <p className="text-sm text-ink-muted">
                El precio no ha cambiado desde que se empezó a registrar.
              </p>
            )}
            {cambios !== null && cambios.length > 0 && (
              <ul className="text-sm divide-y divide-line border-y border-line">
                {cambios.map((c) => (
                  <li key={c.id} className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 py-2">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <span className="text-ink-muted line-through">{formatMoney(c.pvp_anterior)}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-ink-subtle" aria-label="cambió a" />
                      <span className="font-medium">{formatMoney(c.pvp_nuevo)}</span>
                    </span>
                    <span className="text-ink-muted text-right">
                      {fechaHora(c.cambiado_at)} · {c.profiles?.nombre ?? "—"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="precios-titulo">
            <h3 id="precios-titulo" className="text-sm font-sans font-semibold mb-2">
              Precios a los que se vendió
            </h3>
            {ventas === null && !error && <Cargando />}
            {error && <p className="alert-error" role="alert">{error}</p>}
            {ventas !== null && precios.length === 0 && (
              <p className="text-sm text-ink-muted">Todavía no tiene ventas.</p>
            )}
            {precios.length > 0 && (
              <ul className="text-sm divide-y divide-line border-y border-line">
                {precios.map((p) => (
                  <li key={p.pvp} className="flex justify-between gap-3 py-2">
                    <span>
                      <span className="font-medium tabular-nums">{formatMoney(p.pvp)}</span>
                      {p.pvp === producto.pvp && (
                        <span className="ml-2 text-xs text-emerald-700 font-medium">Precio actual</span>
                      )}
                    </span>
                    <span className="text-ink-muted text-right">
                      {p.unidades} {p.unidades === 1 ? "unidad" : "unidades"} ·{" "}
                      {p.desde === p.hasta ? fechaHora(p.desde) : `${fechaHora(p.desde)} – ${fechaHora(p.hasta)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {ventas !== null && ventas.length > 0 && (
            <section aria-labelledby="ventas-titulo">
              <h3 id="ventas-titulo" className="text-sm font-sans font-semibold mb-2">
                Últimas ventas
              </h3>
              <ul className="text-sm divide-y divide-line border-y border-line">
                {ventas.map((v) => {
                  const anulada = v.boletas.estado !== "activa";
                  return (
                    <li key={v.id} className={cn("flex justify-between gap-3 py-2", anulada && "text-ink-subtle")}>
                      <span>
                        {fechaHora(v.boletas.fecha)} · {METODO_LABEL[v.boletas.metodo_pago] ?? v.boletas.metodo_pago}
                        {anulada && <span className="ml-2 text-xs font-medium text-rose-700">Anulada</span>}
                      </span>
                      <span className={cn("tabular-nums text-right", anulada && "line-through")}>
                        {v.cantidad} × {formatMoney(v.pvp_unitario)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "agotado" | "bajo" }) {
  return (
    <div className="rounded-lg bg-cream-50 border-hairline py-2.5 px-1">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd
        className={cn(
          "text-xl font-semibold tabular-nums",
          tone === "agotado" && "text-rose-700",
          tone === "bajo" && "text-amber-700"
        )}
      >
        {value}
      </dd>
      {tone === "agotado" && <span className="text-xs text-rose-700">Agotado</span>}
    </div>
  );
}

function Cargando() {
  return (
    <p className="flex items-center gap-2 text-sm text-ink-muted">
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Cargando…
    </p>
  );
}
