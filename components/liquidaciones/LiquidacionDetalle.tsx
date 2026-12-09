"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, FileText, Paperclip, Plus, Share2, Trash2, Undo2 } from "lucide-react";
import {
  agregarAjuste,
  agregarCargo,
  cambiarEstadoPago,
  deshacerCorte,
  guardarFactura,
  quitarCargo,
} from "@/app/actions/liquidaciones";
import { createClient } from "@/lib/supabase/client";
import {
  dinero,
  ESTADO_PAGO,
  filasResumen,
  nombreArchivoLiquidacion,
  textoWhatsApp,
  type DatosLiquidacion,
} from "@/lib/liquidaciones";
import { cn, formatMoney } from "@/lib/utils";
import { EstadoChips } from "./EstadoChips";
import { METODO_PAGO_MARCA } from "@/lib/pagos";

const fechaDia = (d: string) =>
  new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

interface Props {
  liquidacion: {
    id: string;
    eventoId: string;
    pagoEstado: string;
    facturaEstado: string;
    facturaNumero: string | null;
    facturaFecha: string | null;
    facturaArchivo: string | null;
    editable: boolean;
    marcaId: string;
    montoPagado: number;
  };
  datos: DatosLiquidacion;
  cargos: { id: string; concepto: string; descripcion: string; monto: number }[];
  ajustesSiguiente: { id: string; monto: number; motivo: string }[];
  anuladas: string[];
  lineaIds: string[];
  archivoUrl: string | null;
  telefono: string | null;
  absorbidas: { id: string; periodo: string; saldo: number }[];
  destino: { id: string; periodo: string } | null;
  pagos: { id: string; fecha: string; monto: number; metodo: string; comprobante: string | null; anulado: boolean }[];
}

const fechaCorta = (iso: string) =>
  new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", timeZone: "America/Guayaquil" }).format(new Date(iso));

/** Número de WhatsApp en formato internacional (Ecuador por defecto) */
function numeroWhatsApp(tel: string | null): string {
  const d = (tel ?? "").replace(/\D/g, "");
  if (d.startsWith("593")) return d;
  if (d.startsWith("0") && d.length === 10) return `593${d.slice(1)}`;
  return d;
}

export function LiquidacionDetalle({
  liquidacion: l,
  datos,
  cargos,
  ajustesSiguiente,
  anuladas,
  lineaIds,
  archivoUrl,
  telefono,
  absorbidas,
  destino,
  pagos,
}: Props) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [form, setForm] = useState<"cargo" | "ajuste" | null>(null);
  const [confirmarDeshacer, setConfirmarDeshacer] = useState(false);

  async function correr(clave: string, accion: () => Promise<{ error?: string } | { success: boolean }>) {
    setError(null);
    setOcupado(clave);
    const res = await accion();
    setOcupado(null);
    if ("error" in res && res.error) {
      setError(res.error);
      return false;
    }
    router.refresh();
    return true;
  }

  async function pdf(): Promise<{ blob: Blob; nombre: string; texto: string } | null> {
    try {
      const mod = await import("@/lib/liquidacion-pdf");
      const doc = await mod.crearPdfLiquidacion(datos);
      return { blob: doc.output("blob"), nombre: nombreArchivoLiquidacion(datos), texto: textoWhatsApp(datos) };
    } catch {
      setError("No se pudo generar el PDF. Intenta de nuevo.");
      return null;
    }
  }

  function descargar(blob: Blob, nombre: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function descargarPdf() {
    setOcupado("pdf");
    const r = await pdf();
    setOcupado(null);
    if (r) descargar(r.blob, r.nombre);
  }

  async function compartir() {
    setError(null);
    setOcupado("compartir");
    const r = await pdf();
    setOcupado(null);
    if (!r) return;
    const archivo = new File([r.blob], r.nombre, { type: "application/pdf" });
    // En el celular se abre el menú de compartir con el PDF adjunto (WhatsApp incluido)
    if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [archivo] })) {
      try {
        await navigator.share({ files: [archivo], text: r.texto });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    // En computadora: se descarga el PDF y se abre WhatsApp con el mensaje para adjuntarlo
    descargar(r.blob, r.nombre);
    window.open(`https://wa.me/${numeroWhatsApp(telefono)}?text=${encodeURIComponent(r.texto)}`, "_blank", "noopener");
  }

  const negativo = datos.montoFinal < 0;

  return (
    <div className="space-y-6">
      <section aria-labelledby="monto-titulo" className="card space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="monto-titulo" className="text-sm text-ink-muted font-sans">
              {negativo ? "Saldo a favor de Dominga" : "Monto a pagar a la marca"}
            </h2>
            <p className={cn("text-3xl font-semibold tabular-nums", negativo && "text-rose-700")}>
              {formatMoney(Math.abs(datos.montoFinal))}
            </p>
            <EstadoChips pago={l.pagoEstado} factura={l.facturaEstado} />
          </div>
        </div>
        {negativo && (
          <p className="text-sm text-ink-muted">
            Los descuentos superan lo vendido: el saldo se descuenta en el siguiente corte de esta marca.
          </p>
        )}
        {destino && (
          <p className="text-sm">
            Este saldo se sumó a{" "}
            <Link href={`/liquidaciones/${destino.id}`} className="font-medium text-rose-700 hover:underline">
              {destino.periodo}
            </Link>
            .
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button className="btn-secondary" onClick={descargarPdf} disabled={ocupado !== null}>
            <Download size={16} aria-hidden />
            {ocupado === "pdf" ? "Generando…" : "PDF"}
          </button>
          <button className="btn-primary" onClick={compartir} disabled={ocupado !== null}>
            <Share2 size={16} aria-hidden />
            {ocupado === "compartir" ? "Generando…" : "Compartir"}
          </button>
        </div>
      </section>

      <section aria-labelledby="resumen-titulo" className="card space-y-3">
        <h2 id="resumen-titulo" className="text-lg">Resumen</h2>
        <dl className="text-sm space-y-1.5">
          {filasResumen(datos).map(([label, valor], i) => (
            <div key={`${label}-${i}`} className="flex justify-between gap-3">
              <dt className="text-ink-muted min-w-0 break-words">{label}</dt>
              <dd className={cn("tabular-nums shrink-0", valor < 0 && "text-rose-700")}>{dinero(valor)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 pt-2 border-t border-line font-semibold">
            <dt>Monto final</dt>
            <dd className={cn("tabular-nums", negativo && "text-rose-700")}>{dinero(datos.montoFinal)}</dd>
          </div>
          {datos.tieneIva && datos.totales.iva > 0 && (
            <p className="text-xs text-ink-muted">Lo cobrado incluye {formatMoney(datos.totales.iva)} de IVA (informativo).</p>
          )}
        </dl>

        {absorbidas.length > 0 && (
          <ul className="text-xs text-ink-muted space-y-0.5">
            {absorbidas.map((a) => (
              <li key={a.id}>
                Saldo de cortes anteriores incluye{" "}
                <Link href={`/liquidaciones/${a.id}`} className="text-rose-700 hover:underline">
                  {a.periodo}
                </Link>{" "}
                ({formatMoney(a.saldo)})
              </li>
            ))}
          </ul>
        )}

        {ajustesSiguiente.length > 0 && (
          <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 space-y-0.5">
            <p className="font-medium">Ajustes que entran en el siguiente corte de la marca:</p>
            {ajustesSiguiente.map((a) => (
              <p key={a.id}>
                {formatMoney(a.monto)} · {a.motivo}
              </p>
            ))}
          </div>
        )}

        {l.editable && cargos.length > 0 && (
          <div>
            <h3 className="text-xs font-sans font-semibold text-ink-muted mb-1">Descuentos a la marca</h3>
            <ul className="text-sm divide-y divide-line border-y border-line">
              {cargos.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 break-words">{c.descripcion}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span className="tabular-nums">−{formatMoney(c.monto)}</span>
                    <button
                      className="btn-icon text-rose-700"
                      aria-label={`Quitar ${c.descripcion}`}
                      title="Quitar (por ejemplo, si la marca lo pagó aparte)"
                      disabled={ocupado !== null}
                      onClick={() => correr(`cargo-${c.id}`, () => quitarCargo(c.id, l.id, l.eventoId))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {l.editable && (
            <button className="btn-secondary flex-1" onClick={() => setForm(form === "cargo" ? null : "cargo")} aria-expanded={form === "cargo"}>
              <Plus size={16} aria-hidden />
              Descuento
            </button>
          )}
          <button className="btn-secondary flex-1" onClick={() => setForm(form === "ajuste" ? null : "ajuste")} aria-expanded={form === "ajuste"}>
            <Plus size={16} aria-hidden />
            Ajuste
          </button>
        </div>
        {form === "cargo" && (
          <MontoForm
            titulo="Descuento a la marca"
            ayuda="Fee, stand, envío u otro cobro que se resta de lo que se le paga."
            conConcepto
            ocupado={ocupado === "form"}
            onCancel={() => setForm(null)}
            onSubmit={async ({ monto, texto, concepto }) => {
              const ok = await correr("form", () =>
                agregarCargo(l.id, l.eventoId, { concepto: concepto ?? "otro", descripcion: texto, monto })
              );
              if (ok) setForm(null);
            }}
          />
        )}
        {form === "ajuste" && (
          <MontoForm
            titulo="Ajuste"
            ayuda={
              l.editable
                ? "Positivo a favor de la marca, negativo en contra. Entra en esta liquidación."
                : "Positivo a favor de la marca, negativo en contra. Como esta liquidación ya está cerrada, entra en el siguiente corte de la marca."
            }
            permitirNegativo
            ocupado={ocupado === "form"}
            onCancel={() => setForm(null)}
            onSubmit={async ({ monto, texto }) => {
              const ok = await correr("form", () => agregarAjuste(l.id, l.eventoId, { monto, motivo: texto }));
              if (ok) setForm(null);
            }}
          />
        )}
      </section>

      <section aria-labelledby="pago-titulo" className="card space-y-2">
        <h2 id="pago-titulo" className="text-lg">Pago</h2>
        <p className="text-sm">
          Estado: <strong>{ESTADO_PAGO[l.pagoEstado] ?? l.pagoEstado}</strong>
        </p>
        {l.montoPagado > 0 && (
          <p className="text-sm tabular-nums">
            Pagado {formatMoney(l.montoPagado)}
            {datos.montoFinal - l.montoPagado > 0.004 && ` · falta ${formatMoney(datos.montoFinal - l.montoPagado)}`}
          </p>
        )}
        {pagos.length > 0 && (
          <ul className="text-sm divide-y divide-line border-y border-line">
            {pagos.map((p) => (
              <li key={p.id} className={cn("flex justify-between gap-3 py-1.5", p.anulado && "text-ink-muted line-through")}>
                <span className="min-w-0">
                  {fechaDia(p.fecha)} · {METODO_PAGO_MARCA[p.metodo] ?? p.metodo}
                  {p.comprobante && ` · ${p.comprobante}`}
                </span>
                <span className="tabular-nums shrink-0">{formatMoney(p.monto)}</span>
              </li>
            ))}
          </ul>
        )}
        {!destino && datos.montoFinal - l.montoPagado > 0.004 && (
          <Link href={`/marcas/${l.marcaId}?pagar=${l.id}#pagos-titulo`} className="btn-primary w-full sm:w-auto">
            Registrar pago
          </Link>
        )}
        {l.editable && !negativo && datos.montoFinal > 0 && (
          <button
            className="btn-secondary w-full sm:w-auto"
            disabled={ocupado !== null}
            onClick={() =>
              correr("pago", () =>
                cambiarEstadoPago(l.id, l.eventoId, l.pagoEstado === "acumulado" ? "pendiente" : "acumulado")
              )
            }
          >
            {l.pagoEstado === "acumulado" ? "Volver a «Por pagar»" : "Acumular al siguiente corte"}
          </button>
        )}
        {l.pagoEstado === "acumulado" && !destino && !negativo && (
          <p className="text-xs text-ink-muted">
            Se le reporta la venta a la marca pero se paga junto con su siguiente liquidación. Sigue contando como deuda.
          </p>
        )}
      </section>

      <FacturaSection
        liquidacionId={l.id}
        eventoId={l.eventoId}
        estado={l.facturaEstado}
        numero={l.facturaNumero}
        fecha={l.facturaFecha}
        archivo={l.facturaArchivo}
        archivoUrl={archivoUrl}
        onError={setError}
      />

      <section aria-labelledby="ventas-titulo" className="space-y-2">
        <h2 id="ventas-titulo" className="text-lg">
          Ventas <span className="text-sm font-sans text-ink-muted">({datos.lineas.length})</span>
        </h2>
        {datos.lineas.length === 0 ? (
          <p className="text-sm text-ink-muted">Este corte no tiene ventas (solo descuentos o saldos).</p>
        ) : (
          <ul className="card p-0 divide-y divide-line text-sm">
            {datos.lineas.map((v, i) => (
              <li key={lineaIds[i]} className="px-4 py-2">
                <div className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">
                    {v.cantidad} × {v.descripcion}
                  </span>
                  <span className="tabular-nums shrink-0">{formatMoney(v.cobrado)}</span>
                </div>
                <p className="text-xs text-ink-muted">
                  {fechaCorta(v.fecha)}
                  {v.descuento > 0 && ` · precio ${formatMoney(v.lista)}, descuento −${formatMoney(v.descuento)}`}
                  {v.vendidoEn && ` · vendido en ${v.vendidoEn}`}
                  {anuladas.includes(lineaIds[i] ?? "") && (
                    <span className="text-rose-700"> · anulada después del corte (va como ajuste)</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error && <p className="alert-error" role="alert">{error}</p>}

      {l.editable && (
        <section className="border-t border-line pt-4">
          {confirmarDeshacer ? (
            <div className="rounded-lg bg-cream-100 p-3 space-y-3">
              <p className="text-sm">
                Se borra esta liquidación y sus ventas vuelven a quedar pendientes de corte. Úsalo solo si el corte se hizo
                por error.
              </p>
              <div className="flex gap-2">
                <button className="btn-secondary flex-1" onClick={() => setConfirmarDeshacer(false)}>Cancelar</button>
                <button
                  className="btn-danger flex-1"
                  disabled={ocupado !== null}
                  onClick={async () => {
                    setOcupado("deshacer");
                    const res = await deshacerCorte(l.id, l.eventoId);
                    setOcupado(null);
                    if ("error" in res) setError(res.error ?? "No se pudo deshacer.");
                    else router.push(`/eventos/${l.eventoId}/cortes`);
                  }}
                >
                  {ocupado === "deshacer" ? "Deshaciendo…" : "Deshacer corte"}
                </button>
              </div>
            </div>
          ) : (
            <button className="btn-secondary text-ink-muted" onClick={() => setConfirmarDeshacer(true)}>
              <Undo2 size={16} aria-hidden />
              Deshacer este corte
            </button>
          )}
        </section>
      )}
    </div>
  );
}

function MontoForm({
  titulo,
  ayuda,
  conConcepto,
  permitirNegativo,
  ocupado,
  onCancel,
  onSubmit,
}: {
  titulo: string;
  ayuda: string;
  conConcepto?: boolean;
  permitirNegativo?: boolean;
  ocupado: boolean;
  onCancel: () => void;
  onSubmit: (v: { monto: number; texto: string; concepto?: "stand" | "fee" | "envio" | "otro" }) => void;
}) {
  const [monto, setMonto] = useState("");
  const [texto, setTexto] = useState("");
  const [concepto, setConcepto] = useState<"stand" | "fee" | "envio" | "otro">("otro");
  const [error, setError] = useState<string | null>(null);
  const etiquetas = { stand: "Stand / participación", fee: "Fee mensual", envio: "Envío", otro: "" };

  return (
    <form
      className="rounded-lg border border-line p-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(monto.replace(",", "."));
        if (!monto.trim() || isNaN(n) || n === 0 || (!permitirNegativo && n < 0)) {
          setError(permitirNegativo ? "Ingresa un monto distinto de cero" : "Ingresa un monto mayor a cero");
          return;
        }
        const t = texto.trim() || etiquetas[concepto];
        if (!t) {
          setError("Escribe el concepto");
          return;
        }
        setError(null);
        onSubmit({ monto: n, texto: t, concepto });
      }}
    >
      <div>
        <p className="font-medium text-sm">{titulo}</p>
        <p className="text-xs text-ink-muted">{ayuda}</p>
      </div>
      {conConcepto && (
        <div>
          <label className="label" htmlFor="cargo-concepto">Tipo</label>
          <select
            id="cargo-concepto"
            className="input mt-1"
            value={concepto}
            onChange={(e) => setConcepto(e.target.value as typeof concepto)}
          >
            <option value="stand">Stand / participación</option>
            <option value="fee">Fee mensual</option>
            <option value="envio">Envío</option>
            <option value="otro">Otro</option>
          </select>
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="label" htmlFor="form-monto">Monto ($)</label>
          <input
            id="form-monto"
            inputMode={permitirNegativo ? "text" : "decimal"}
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            className="input mt-1"
            placeholder={permitirNegativo ? "-5.00" : "0.00"}
          />
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor="form-texto">{conConcepto ? "Detalle" : "Motivo"}</label>
          <input
            id="form-texto"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={conConcepto ? 120 : 300}
            className="input mt-1"
            placeholder={conConcepto ? etiquetas[concepto] || "Ej: Bolsas" : "Ej: Producto devuelto"}
          />
        </div>
      </div>
      {error && <p className="text-xs text-rose-700" role="alert">{error}</p>}
      <div className="flex gap-2 justify-end">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={ocupado}>{ocupado ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  );
}

function FacturaSection({
  liquidacionId,
  eventoId,
  estado,
  numero,
  fecha,
  archivo,
  archivoUrl,
  onError,
}: {
  liquidacionId: string;
  eventoId: string;
  estado: string;
  numero: string | null;
  fecha: string | null;
  archivo: string | null;
  archivoUrl: string | null;
  onError: (e: string | null) => void;
}) {
  const router = useRouter();
  const [valores, setValores] = useState({ estado, numero: numero ?? "", fecha: fecha ?? "" });
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const cambiado = valores.estado !== estado || valores.numero !== (numero ?? "") || valores.fecha !== (fecha ?? "");

  async function guardar() {
    onError(null);
    setGuardando(true);
    const res = await guardarFactura(liquidacionId, eventoId, {
      ...valores,
      estado: valores.estado as "pendiente" | "recibida" | "no_aplica",
    });
    setGuardando(false);
    if ("error" in res) onError(res.error ?? "No se pudo guardar la factura.");
    else router.refresh();
  }

  async function subir(file: File) {
    onError(null);
    if (file.size > 10 * 1024 * 1024) {
      onError("El archivo pesa más de 10 MB.");
      return;
    }
    setSubiendo(true);
    const limpio = file.name.normalize("NFD").replace(/[^\w.-]+/g, "-").slice(-80);
    const ruta = `${liquidacionId}/${Date.now()}-${limpio}`;
    const { error } = await createClient().storage.from("facturas").upload(ruta, file, { contentType: file.type });
    setSubiendo(false);
    if (error) {
      onError("No se pudo subir el archivo. Revisa la conexión e intenta de nuevo.");
      return;
    }
    // Subir la factura la marca como recibida
    if (valores.estado === "pendiente") setValores((x) => ({ ...x, estado: "recibida" }));
    onError(null);
    setGuardando(true);
    const res = await guardarFactura(liquidacionId, eventoId, {
      ...valores,
      estado: valores.estado === "pendiente" ? "recibida" : (valores.estado as "recibida" | "no_aplica"),
      archivo: ruta,
    });
    setGuardando(false);
    if ("error" in res) onError(res.error ?? "No se pudo guardar la factura.");
    else router.refresh();
  }

  return (
    <section aria-labelledby="factura-titulo" className="card space-y-3">
      <h2 id="factura-titulo" className="text-lg flex items-center gap-2">
        <FileText className="w-4 h-4" aria-hidden />
        Factura de la marca
      </h2>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Estado de la factura">
        {[
          { v: "pendiente", t: "Pendiente" },
          { v: "recibida", t: "Recibida" },
          { v: "no_aplica", t: "No factura" },
        ].map((op) => (
          <button
            key={op.v}
            type="button"
            role="radio"
            aria-checked={valores.estado === op.v}
            onClick={() => setValores((x) => ({ ...x, estado: op.v }))}
            className={cn(
              "min-h-touch rounded-lg border text-sm font-medium",
              valores.estado === op.v ? "border-rose-700 bg-rose-50 text-rose-800" : "border-line bg-white"
            )}
          >
            {op.t}
          </button>
        ))}
      </div>
      {valores.estado === "recibida" && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="f-numero">Número</label>
            <input
              id="f-numero"
              value={valores.numero}
              onChange={(e) => setValores((x) => ({ ...x, numero: e.target.value }))}
              maxLength={50}
              className="input mt-1"
              placeholder="001-001-000123"
            />
          </div>
          <div>
            <label className="label" htmlFor="f-fecha">Fecha</label>
            <input
              id="f-fecha"
              type="date"
              value={valores.fecha}
              onChange={(e) => setValores((x) => ({ ...x, fecha: e.target.value }))}
              className="input mt-1"
            />
          </div>
        </div>
      )}
      {cambiado && (
        <button className="btn-primary w-full sm:w-auto" onClick={() => guardar()} disabled={guardando}>
          {guardando ? "Guardando…" : "Guardar factura"}
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <label className={cn("btn-secondary cursor-pointer", subiendo && "opacity-60 pointer-events-none")}>
          <Paperclip size={16} aria-hidden />
          {subiendo ? "Subiendo…" : archivo ? "Cambiar archivo o foto" : "Subir archivo o foto"}
          <input
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) subir(f);
              e.target.value = "";
            }}
          />
        </label>
        {archivoUrl && (
          <a href={archivoUrl} target="_blank" rel="noopener" className="text-sm font-medium text-rose-700 hover:underline min-h-touch inline-flex items-center">
            Ver factura
          </a>
        )}
      </div>
    </section>
  );
}
