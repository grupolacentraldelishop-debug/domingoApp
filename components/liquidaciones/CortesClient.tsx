"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronRight, Scissors } from "lucide-react";
import { cerrarEvento, cerrarMesVitrina } from "@/app/actions/liquidaciones";
import {
  dinero,
  mesesCerrables,
  mesTerminado,
  nombreMes,
  previsualizarCorte,
  type ParticipacionCorte,
  type VentaPendiente,
} from "@/lib/liquidaciones";
import { cn, formatMoney } from "@/lib/utils";
import { EstadoChips } from "./EstadoChips";

export type VentaPendienteFecha = VentaPendiente & { dia: string };

export interface LiquidacionResumen {
  id: string;
  expositorId: string;
  marca: string;
  tipo: string;
  mes: string | null;
  periodoInicio: string;
  periodoFin: string;
  cobrado: number;
  final: number;
  pagoEstado: string;
  facturaEstado: string;
}

interface Props {
  evento: { id: string; tipo: "evento" | "vitrina"; estado: string; liquidadoFuera: boolean };
  hoy: string;
  participaciones: Omit<ParticipacionCorte, "yaCortada">[];
  pendientes: VentaPendienteFecha[];
  ajustesPendientes: [string, number][];
  saldosAcumulados: [string, number][];
  liquidaciones: LiquidacionResumen[];
}

function finDeMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${mes}-${String(ultimo).padStart(2, "0")}`;
}

export function CortesClient({
  evento,
  hoy,
  participaciones,
  pendientes,
  ajustesPendientes,
  saldosAcumulados,
  liquidaciones,
}: Props) {
  const router = useRouter();
  const esVitrina = evento.tipo === "vitrina";
  const meses = mesesCerrables(hoy);
  const [mes, setMes] = useState(meses[0] ?? "");
  const [confirmando, setConfirmando] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const ventasCorte = esVitrina ? pendientes.filter((v) => mes && v.dia <= finDeMes(mes)) : pendientes;
  const cortadas = new Set(
    liquidaciones.filter((l) => !esVitrina || l.mes === mes).map((l) => l.expositorId)
  );
  const vista = previsualizarCorte(
    esVitrina ? "mes_vitrina" : "evento",
    participaciones.map((p) => ({ ...p, yaCortada: cortadas.has(p.id) })),
    ventasCorte,
    new Map(ajustesPendientes),
    new Map(saldosAcumulados)
  );
  const totalFinal = vista.reduce((s, c) => s + Math.max(0, c.final), 0);
  const yaCerrado = !esVitrina && liquidaciones.length > 0;

  async function cerrar() {
    setError(null);
    setAviso(null);
    setCerrando(true);
    const res = esVitrina ? await cerrarMesVitrina(evento.id, mes) : await cerrarEvento(evento.id);
    setCerrando(false);
    setConfirmando(false);
    if ("error" in res) {
      setError(res.error ?? "No se pudo hacer el corte.");
      return;
    }
    setAviso(
      res.cortes === 0
        ? "No había ventas ni descuentos pendientes: no se creó ninguna liquidación."
        : `Listo: ${res.cortes} ${res.cortes === 1 ? "liquidación creada" : "liquidaciones creadas"}.`
    );
    router.refresh();
  }

  // Agrupa las liquidaciones: por mes en la Vitrina, una sola lista en un pop-up
  const grupos = new Map<string, LiquidacionResumen[]>();
  for (const l of liquidaciones) {
    const clave = esVitrina ? (l.mes ?? "") : "evento";
    grupos.set(clave, [...(grupos.get(clave) ?? []), l]);
  }

  if (evento.liquidadoFuera) {
    return (
      <p className="card text-sm">
        Las marcas de este pop-up se pagaron fuera de la app, antes de que existieran los cortes. No hay liquidaciones que
        generar.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="corte-titulo" className="card space-y-4">
        <div>
          <h2 id="corte-titulo" className="text-lg flex items-center gap-2">
            <Scissors className="w-4 h-4" aria-hidden />
            {esVitrina ? "Cerrar mes de Vitrina" : yaCerrado ? "Ventas después del cierre" : "Cerrar evento"}
          </h2>
          {yaCerrado && (
            <p className="text-sm text-ink-muted">
              El pop-up ya está cerrado. Si se registraron ventas después (por ejemplo, ventas sin conexión que llegaron
              tarde), se pueden liquidar en un corte complementario.
            </p>
          )}
        </div>

        {esVitrina && (
          <div>
            <label htmlFor="mes-corte" className="label">Mes</label>
            <select
              id="mes-corte"
              value={mes}
              onChange={(e) => {
                setMes(e.target.value);
                setConfirmando(false);
              }}
              className="input mt-1 sm:w-64"
            >
              {meses.map((m) => (
                <option key={m} value={m}>{nombreMes(m)}</option>
              ))}
            </select>
            {mes && !mesTerminado(mes, hoy) && (
              <p className="text-xs text-amber-800 mt-1">
                {nombreMes(mes)} todavía no termina. Lo que se venda después del corte quedará para un corte complementario.
              </p>
            )}
          </div>
        )}

        {vista.length === 0 ? (
          <p className="text-sm text-ink-muted">
            {esVitrina ? "No hay ventas ni descuentos pendientes en este mes." : "No hay ventas ni descuentos pendientes de liquidar."}
          </p>
        ) : (
          <>
            <ul className="divide-y divide-line border-y border-line text-sm">
              {vista.map((c) => (
                <li key={c.expositorId} className="py-2">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium break-words min-w-0">{c.nombre}</span>
                    <span className={cn("tabular-nums font-semibold shrink-0", c.final < 0 && "text-rose-700")}>
                      {dinero(c.final)}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {c.unidades} {c.unidades === 1 ? "pieza" : "piezas"} · cobrado {formatMoney(c.cobrado)} · marca{" "}
                    {formatMoney(c.marca)}
                    {c.cargos > 0 && ` · descuentos −${formatMoney(c.cargos)}`}
                    {c.ajustes !== 0 && ` · ajustes ${dinero(c.ajustes)}`}
                    {c.saldoAnterior !== 0 && ` · saldo anterior ${dinero(c.saldoAnterior)}`}
                  </p>
                </li>
              ))}
            </ul>
            <p className="text-sm flex justify-between font-medium">
              <span>Total a pagar a marcas</span>
              <span className="tabular-nums">{formatMoney(totalFinal)}</span>
            </p>

            {confirmando ? (
              <div className="rounded-lg bg-cream-100 p-3 space-y-3">
                <p className="text-sm">
                  Se {vista.length === 1 ? "creará 1 liquidación" : `crearán ${vista.length} liquidaciones`}
                  {esVitrina ? ` de ${nombreMes(mes)}` : " y el pop-up quedará cerrado"}. Las ventas incluidas ya no se podrán
                  editar: las correcciones se hacen con ajustes.
                </p>
                <div className="flex gap-2">
                  <button className="btn-secondary flex-1" onClick={() => setConfirmando(false)} disabled={cerrando}>
                    Cancelar
                  </button>
                  <button className="btn-primary flex-1" onClick={cerrar} disabled={cerrando}>
                    {cerrando ? "Generando…" : "Confirmar corte"}
                  </button>
                </div>
              </div>
            ) : (
              <button className="btn-primary w-full sm:w-auto" onClick={() => setConfirmando(true)}>
                {esVitrina
                  ? `Cerrar ${nombreMes(mes)}`
                  : yaCerrado
                    ? "Generar corte complementario"
                    : "Cerrar evento y generar cortes"}
              </button>
            )}
          </>
        )}

        {error && <p className="alert-error" role="alert">{error}</p>}
        {aviso && (
          <p className="text-sm text-emerald-800 flex items-center gap-1.5" role="status">
            <CheckCircle2 className="w-4 h-4" aria-hidden />
            {aviso}
          </p>
        )}
      </section>

      <section aria-labelledby="liquidaciones-titulo" className="space-y-4">
        <h2 id="liquidaciones-titulo" className="text-lg">
          Liquidaciones <span className="text-sm font-sans text-ink-muted">({liquidaciones.length})</span>
        </h2>
        {liquidaciones.length === 0 && <p className="text-sm text-ink-muted">Todavía no hay cortes en este espacio.</p>}
        {Array.from(grupos.entries()).map(([clave, items]) => (
          <div key={clave}>
            {esVitrina && (
              <h3 className="text-sm font-sans font-semibold uppercase tracking-wide text-ink-muted mb-2">
                {nombreMes(clave)}
              </h3>
            )}
            <ul className="card p-0 divide-y divide-line">
              {items.map((l) => (
                <li key={l.id}>
                  <Link href={`/liquidaciones/${l.id}`} className="flex items-center gap-3 px-4 py-3 min-h-touch hover:bg-cream-50">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium break-words">{l.marca}</p>
                      <EstadoChips pago={l.pagoEstado} factura={l.facturaEstado} />
                    </div>
                    <span className={cn("tabular-nums font-semibold shrink-0", l.final < 0 && "text-rose-700")}>
                      {dinero(l.final)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  );
}
