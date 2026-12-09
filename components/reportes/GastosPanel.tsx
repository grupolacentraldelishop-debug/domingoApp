"use client";

import { formatMoney } from "@/lib/utils";
import { GastoFila } from "@/components/gastos/GastoFila";
import { RegistrarGasto } from "@/components/gastos/RegistrarGasto";
import type { GastoVista, Opcion } from "@/components/gastos/tipos";

interface Props {
  evento: Opcion;
  gastos: GastoVista[];
  categorias: Opcion[];
  hoy: string;
}

export function GastosPanel({ evento, gastos, categorias, hoy }: Props) {
  const total = gastos.reduce((acc, g) => acc + g.monto, 0);
  const falta = gastos.reduce((acc, g) => acc + g.monto - g.montoPagado, 0);

  return (
    <div className="space-y-3">
      <div className="card flex items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Gastos de este espacio</h3>
          {falta > 0.004 && <p className="text-xs text-ink-muted">Falta pagar {formatMoney(falta)}</p>}
        </div>
        <span className="text-lg font-semibold tabular-nums text-rose-700">{formatMoney(total)}</span>
      </div>
      {gastos.length === 0 ? (
        <p className="text-sm text-ink-muted">Sin gastos registrados.</p>
      ) : (
        <ul className="card p-0 divide-y divide-line">
          {gastos.map((g) => (
            <GastoFila key={g.id} gasto={g} hoy={hoy} mostrarAmbito={false} />
          ))}
        </ul>
      )}
      <RegistrarGasto categorias={categorias} hoy={hoy} eventoFijo={evento} className="btn-secondary w-full" />
    </div>
  );
}
