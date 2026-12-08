"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, Lock } from "lucide-react";
import { cerrarCaja } from "@/app/actions/caja";
import { cuadre, textoDiferencia } from "@/lib/caja";
import { cn, formatDateTime, formatMoney } from "@/lib/utils";

export interface CierreGuardado {
  fondo_inicial: number;
  ventas_efectivo: number;
  ventas_tarjeta: number;
  ventas_transferencia: number;
  num_boletas: number;
  num_anuladas: number;
  efectivo_esperado: number;
  efectivo_contado: number;
  diferencia: number;
  nota: string | null;
  cerrado_at: string;
  cerrado_por_nombre: string | null;
}

export interface TotalesVivos {
  efectivo: number;
  tarjeta: number;
  transferencia: number;
  boletas: number;
  anuladas: number;
}

interface Props {
  eventoId: string;
  dia: string;
  diaLabel: string;
  vivo: TotalesVivos;
  cierre: CierreGuardado | null;
}

function aNumero(texto: string): number | null {
  const limpio = texto.replace(/\s|\$/g, "").replace(",", ".");
  if (limpio === "") return null;
  const n = Number(limpio);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

export function CierreCaja({ eventoId, dia, diaLabel, vivo, cierre }: Props) {
  const [editando, setEditando] = useState(cierre === null);
  const [fondo, setFondo] = useState(cierre ? String(cierre.fondo_inicial) : "");
  const [contado, setContado] = useState(cierre ? String(cierre.efectivo_contado) : "");
  const [nota, setNota] = useState(cierre?.nota ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const fondoNum = aNumero(fondo) ?? 0;
  const contadoNum = aNumero(contado);
  const calc = contadoNum === null ? null : cuadre(fondoNum, vivo.efectivo, contadoNum);
  const fondoInvalido = fondo.trim() !== "" && aNumero(fondo) === null;

  const desactualizado =
    cierre !== null &&
    (cierre.ventas_efectivo !== vivo.efectivo ||
      cierre.ventas_tarjeta !== vivo.tarjeta ||
      cierre.ventas_transferencia !== vivo.transferencia ||
      cierre.num_boletas !== vivo.boletas ||
      cierre.num_anuladas !== vivo.anuladas);

  function guardar() {
    if (contadoNum === null || fondoInvalido) {
      setError("Escribe el efectivo contado (y el fondo inicial si hubo) con números.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await cerrarCaja({
        eventoId,
        dia,
        fondoInicial: fondoNum,
        efectivoContado: contadoNum,
        nota,
      });
      if ("error" in res) setError(res.error ?? "No se pudo guardar el cierre.");
      else setEditando(false);
    });
  }

  if (cierre && !editando) {
    return (
      <section aria-labelledby="cierre-titulo" className="card space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="cierre-titulo" className="text-lg flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-700" aria-hidden />
              Caja cerrada
            </h2>
            <p className="text-sm text-ink-muted">
              {formatDateTime(cierre.cerrado_at)}
              {cierre.cerrado_por_nombre && <> · por {cierre.cerrado_por_nombre}</>}
            </p>
          </div>
          <Diferencia valor={cierre.diferencia} />
        </div>

        {desactualizado && (
          <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
            <p>
              Las ventas de este día cambiaron después del cierre (se registró o anuló una boleta).
              Rehaz el cierre para actualizarlo.
            </p>
          </div>
        )}

        <dl className="text-sm divide-y divide-line border-y border-line">
          <Fila label="Fondo inicial" valor={formatMoney(cierre.fondo_inicial)} />
          <Fila label="Ventas en efectivo" valor={formatMoney(cierre.ventas_efectivo)} />
          <Fila label="Debía haber en caja" valor={formatMoney(cierre.efectivo_esperado)} fuerte />
          <Fila label="Efectivo contado" valor={formatMoney(cierre.efectivo_contado)} fuerte />
        </dl>
        {cierre.nota && (
          <p className="text-sm">
            <span className="text-ink-muted">Nota: </span>
            {cierre.nota}
          </p>
        )}
        <button type="button" onClick={() => setEditando(true)} className="btn-secondary">
          Rehacer cierre
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="cierre-titulo" className="card space-y-4">
      <div>
        <h2 id="cierre-titulo" className="text-lg">
          Cierre de caja
        </h2>
        <p className="text-sm text-ink-muted">
          Cuenta el efectivo al terminar el {diaLabel} y anótalo aquí.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="cierre-fondo" className="label">
            Fondo inicial
          </label>
          <input
            id="cierre-fondo"
            inputMode="decimal"
            autoComplete="off"
            value={fondo}
            onChange={(e) => setFondo(e.target.value)}
            placeholder="0.00"
            aria-describedby="cierre-fondo-ayuda"
            aria-invalid={fondoInvalido || undefined}
            className="input mt-1"
          />
          <p id="cierre-fondo-ayuda" className="text-xs text-ink-muted mt-1">
            Sencillo con el que empezó la caja.
          </p>
        </div>
        <div>
          <label htmlFor="cierre-contado" className="label">
            Efectivo contado
          </label>
          <input
            id="cierre-contado"
            inputMode="decimal"
            autoComplete="off"
            value={contado}
            onChange={(e) => setContado(e.target.value)}
            placeholder="0.00"
            aria-describedby="cierre-contado-ayuda"
            className="input mt-1"
          />
          <p id="cierre-contado-ayuda" className="text-xs text-ink-muted mt-1">
            Todo el efectivo que hay ahora, incluido el fondo.
          </p>
        </div>
      </div>

      <dl className="text-sm rounded-lg bg-cream-50 border-hairline px-3 divide-y divide-line" aria-live="polite">
        <Fila label="Ventas en efectivo del día" valor={formatMoney(vivo.efectivo)} />
        <Fila
          label="Debía haber en caja"
          valor={formatMoney(cuadre(fondoNum, vivo.efectivo, 0).esperado)}
          fuerte
        />
        {calc && (
          <div className="flex items-center justify-between gap-3 py-2">
            <dt className="text-ink-muted">Diferencia</dt>
            <dd>
              <Diferencia valor={calc.diferencia} />
            </dd>
          </div>
        )}
      </dl>

      <div>
        <label htmlFor="cierre-nota" className="label">
          Nota <span className="font-normal text-ink-muted">(opcional)</span>
        </label>
        <textarea
          id="cierre-nota"
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          maxLength={500}
          rows={2}
          placeholder="Ej. se pagaron $5 de hielo con la caja"
          className="input mt-1 resize-none"
        />
      </div>

      {error && (
        <p className="alert-error" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={guardar} disabled={pending} className="btn-primary">
          <CheckCircle2 size={16} aria-hidden />
          {pending ? "Guardando…" : "Guardar cierre"}
        </button>
        {cierre && (
          <button type="button" onClick={() => setEditando(false)} disabled={pending} className="btn-secondary">
            Cancelar
          </button>
        )}
      </div>
    </section>
  );
}

function Fila({ label, valor, fuerte }: { label: string; valor: string; fuerte?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-ink-muted">{label}</dt>
      <dd className={cn("tabular-nums", fuerte && "font-semibold")}>{valor}</dd>
    </div>
  );
}

function Diferencia({ valor }: { valor: number }) {
  const texto = textoDiferencia(valor);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums whitespace-nowrap",
        valor === 0 && "bg-emerald-100 text-emerald-800",
        valor > 0 && "bg-amber-100 text-amber-900",
        valor < 0 && "bg-red-100 text-red-800"
      )}
    >
      {valor === 0 ? texto : `${texto} ${formatMoney(Math.abs(valor))}`}
    </span>
  );
}
