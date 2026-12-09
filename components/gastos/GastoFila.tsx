"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Paperclip, Trash2 } from "lucide-react";
import { borrarGasto, borrarPagoGasto, pagarGasto, urlArchivoGasto } from "@/app/actions/gastos";
import { CUENTAS, ETIQUETA_ESTADO_GASTO, estadoGasto, faltaGasto, type Cuenta } from "@/lib/gastos";
import { cn, formatMoney } from "@/lib/utils";
import { fechaCorta, type GastoVista } from "./tipos";
import { subirArchivoGasto } from "./subirArchivo";

const COLOR: Record<string, string> = {
  pagado: "bg-emerald-50 text-emerald-900",
  parcial: "bg-amber-50 text-amber-900",
  pendiente: "bg-amber-50 text-amber-900",
};

export function GastoFila({ gasto: g, hoy, mostrarAmbito = true }: { gasto: GastoVista; hoy: string; mostrarAmbito?: boolean }) {
  const router = useRouter();
  const estado = estadoGasto({ monto: g.monto, monto_pagado: g.montoPagado });
  const falta = faltaGasto({ monto: g.monto, monto_pagado: g.montoPagado });
  const [abierto, setAbierto] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [montoPago, setMontoPago] = useState(falta.toFixed(2));
  const [fechaPago, setFechaPago] = useState(hoy);
  const [cuenta, setCuenta] = useState<Cuenta>("banco");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function correr(accion: () => Promise<{ error?: string } | { success: boolean }>) {
    setError(null);
    setOcupado(true);
    const res = await accion();
    setOcupado(false);
    if ("error" in res && res.error) {
      setError(res.error);
      return false;
    }
    router.refresh();
    return true;
  }

  async function pagar(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(montoPago.replace(",", "."));
    if (isNaN(n) || n <= 0) return setError("Ingresa un monto mayor a cero");
    if (n > falta + 0.001) return setError(`Solo faltan ${formatMoney(falta)}`);
    const ok = await correr(() => pagarGasto(g.id, g.eventoId, { monto: n, fecha: fechaPago, cuenta }));
    if (ok) setPagando(false);
  }

  async function verArchivo() {
    if (!g.archivo) return;
    const res = await urlArchivoGasto(g.archivo);
    if ("url" in res && res.url) window.open(res.url, "_blank", "noopener");
    else setError("No se pudo abrir el archivo.");
  }

  return (
    <li className="px-4 py-3">
      <button
        type="button"
        className="w-full flex items-start gap-3 text-left min-h-touch"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
      >
        <div className="flex-1 min-w-0">
          <p className="font-medium break-words">
            {g.concepto}
            {g.cuota && <span className="text-ink-muted font-normal"> · cuota {g.cuota.numero} de {g.cuota.total}</span>}
          </p>
          <p className="text-xs text-ink-muted">
            {fechaCorta(g.fecha)}
            {g.categoria && ` · ${g.categoria}`}
            {mostrarAmbito && ` · ${g.ambito}`}
          </p>
          <span className={cn("inline-block text-[11px] leading-4 font-medium px-1.5 py-0.5 rounded mt-1", COLOR[estado])}>
            {ETIQUETA_ESTADO_GASTO[estado]}
            {estado === "parcial" && ` · falta ${formatMoney(falta)}`}
          </span>
        </div>
        <span className="tabular-nums font-semibold shrink-0">{formatMoney(g.monto)}</span>
        <ChevronDown className={cn("w-4 h-4 mt-1 text-ink-subtle shrink-0 transition-transform", abierto && "rotate-180")} aria-hidden />
      </button>

      {abierto && (
        <div className="mt-2 space-y-3">
          {g.nota && <p className="text-sm text-ink-muted italic">{g.nota}</p>}

          {g.pagos.length > 0 && (
            <ul className="text-sm divide-y divide-line border-y border-line">
              {g.pagos.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <span>
                    {fechaCorta(p.fecha)} · {p.cuenta ? CUENTAS[p.cuenta] : "sin cuenta"}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="tabular-nums">{formatMoney(p.monto)}</span>
                    <button
                      className="btn-icon text-ink-muted"
                      aria-label={`Borrar pago de ${formatMoney(p.monto)}`}
                      title="Borrar este pago (si se registró por error)"
                      disabled={ocupado}
                      onClick={() => correr(() => borrarPagoGasto(p.id, g.eventoId))}
                    >
                      <Trash2 size={16} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          {estado !== "pagado" &&
            (pagando ? (
              <form onSubmit={pagar} className="rounded-lg bg-cream-100 p-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="label" htmlFor={`pm-${g.id}`}>Monto ($)</label>
                    <input id={`pm-${g.id}`} inputMode="decimal" className="input mt-1" value={montoPago} onChange={(e) => setMontoPago(e.target.value)} />
                  </div>
                  <div>
                    <label className="label" htmlFor={`pf-${g.id}`}>Fecha</label>
                    <input id={`pf-${g.id}`} type="date" max={hoy} className="input mt-1" value={fechaPago} onChange={(e) => setFechaPago(e.target.value)} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Salió de">
                  {(["banco", "efectivo"] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={cuenta === c}
                      onClick={() => setCuenta(c)}
                      className={cn(
                        "min-h-touch rounded-lg border text-sm",
                        cuenta === c ? "border-rose-700 bg-rose-50 text-rose-800 font-medium" : "border-line bg-white"
                      )}
                    >
                      {CUENTAS[c]}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-ink-muted">Si pagas menos de {formatMoney(falta)}, el resto queda pendiente.</p>
                <div className="flex gap-2 justify-end">
                  <button type="button" className="btn-secondary" onClick={() => setPagando(false)}>Cancelar</button>
                  <button type="submit" className="btn-primary" disabled={ocupado}>{ocupado ? "Guardando…" : "Registrar pago"}</button>
                </div>
              </form>
            ) : (
              <button className="btn-primary w-full sm:w-auto" onClick={() => setPagando(true)}>
                Pagar {formatMoney(falta)}
              </button>
            ))}

          <div className="flex flex-wrap items-center gap-2">
            {g.archivo ? (
              <button className="btn-secondary" onClick={verArchivo}>
                <Paperclip size={16} aria-hidden />
                Ver factura o recibo
              </button>
            ) : (
              <label className={cn("btn-secondary cursor-pointer", ocupado && "opacity-60 pointer-events-none")}>
                <Paperclip size={16} aria-hidden />
                Subir factura o recibo
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="sr-only"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    setOcupado(true);
                    const err = await subirArchivoGasto(g.id, f, g.eventoId);
                    setOcupado(false);
                    if (err) setError(err);
                    else router.refresh();
                  }}
                />
              </label>
            )}
            {!g.esFijo && (
              <button
                className="btn-secondary text-rose-700"
                disabled={ocupado}
                onClick={() => {
                  if (confirm(`¿Borrar el gasto «${g.concepto}»?`)) correr(() => borrarGasto(g.id, g.eventoId));
                }}
              >
                <Trash2 size={16} aria-hidden />
                Borrar gasto
              </button>
            )}
          </div>
          {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
        </div>
      )}
    </li>
  );
}
