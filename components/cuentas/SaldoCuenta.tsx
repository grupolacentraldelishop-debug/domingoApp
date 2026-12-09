"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { guardarSaldoInicial } from "@/app/actions/cuentas";
import { CUENTAS } from "@/lib/gastos";
import type { CuentaCalculada } from "@/lib/cuentas";
import { cn, formatMoney } from "@/lib/utils";

const fechaLarga = (d: string) =>
  new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${d}T12:00:00Z`)
  );

/** Tarjeta de una cuenta con el cálculo explicado y el saldo de partida editable */
export function SaldoCuenta({ cuenta: x, hoy }: { cuenta: CuentaCalculada; hoy: string }) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [fecha, setFecha] = useState(x.desde);
  const [monto, setMonto] = useState(x.inicial.toFixed(2));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(monto.replace(",", "."));
    if (isNaN(n)) return setError("Ingresa el saldo");
    setGuardando(true);
    const res = await guardarSaldoInicial({ cuenta: x.cuenta, fecha, monto: n });
    setGuardando(false);
    if ("error" in res) return setError(res.error ?? "No se pudo guardar.");
    setEditando(false);
    router.refresh();
  }

  const filas: [string, number][] = [
    [`Saldo al ${fechaLarga(x.desde)}`, x.inicial],
    ["+ Ventas cobradas", x.ventas],
    ["− Pagos a marcas", -x.pagosMarcas],
    ["− Gastos pagados", -x.gastos],
  ];

  return (
    <article className="card space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm text-ink-muted font-sans">{CUENTAS[x.cuenta]}</h3>
          <p className={cn("text-2xl font-semibold tabular-nums", x.saldo < 0 && "text-rose-700")}>{formatMoney(x.saldo)}</p>
        </div>
        {!editando && (
          <button className="btn-icon" aria-label={`Cambiar saldo de partida de ${CUENTAS[x.cuenta]}`} onClick={() => setEditando(true)}>
            <Pencil size={16} />
          </button>
        )}
      </div>

      {editando ? (
        <form onSubmit={guardar} className="rounded-lg bg-cream-100 p-3 space-y-2">
          <p className="text-xs text-ink-muted">
            Lo que había en {CUENTAS[x.cuenta]?.toLowerCase()} ese día. Desde esa fecha se suman las ventas y se restan los pagos.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label" htmlFor={`si-f-${x.cuenta}`}>Fecha</label>
              <input id={`si-f-${x.cuenta}`} type="date" max={hoy} className="input mt-1" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor={`si-m-${x.cuenta}`}>Saldo ($)</label>
              <input id={`si-m-${x.cuenta}`} inputMode="decimal" className="input mt-1" value={monto} onChange={(e) => setMonto(e.target.value)} />
            </div>
          </div>
          {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
          <div className="flex gap-2 justify-end">
            <button type="button" className="btn-secondary" onClick={() => setEditando(false)}>Cancelar</button>
            <button type="submit" className="btn-primary" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
          </div>
        </form>
      ) : (
        <dl className="text-sm space-y-1">
          {filas.map(([label, valor]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="tabular-nums">{formatMoney(label.startsWith("−") ? Math.abs(valor) : valor)}</dd>
            </div>
          ))}
        </dl>
      )}
    </article>
  );
}
