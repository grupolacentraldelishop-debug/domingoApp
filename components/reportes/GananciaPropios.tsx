import type { ResumenPropios } from "@/lib/productos-propios";
import { cn, formatMoney } from "@/lib/utils";

/** Ganancia de los productos propios: lo cobrado menos su costo */
export function GananciaPropios({ resumen, titulo = "Productos propios" }: { resumen: ResumenPropios; titulo?: string }) {
  if (resumen.productos.length === 0) return null;
  return (
    <section aria-labelledby="propios-titulo" className="card space-y-3">
      <div>
        <h2 id="propios-titulo" className="text-lg">{titulo}</h2>
        <p className="text-sm text-ink-muted">Sin comisión ni liquidación: la ganancia es lo cobrado menos el costo.</p>
      </div>

      <dl className="grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className="text-xs text-ink-muted">Ingreso</dt>
          <dd className="font-semibold tabular-nums">{formatMoney(resumen.ingreso)}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Costo</dt>
          <dd className="font-semibold tabular-nums">{formatMoney(resumen.costo)}</dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Ganancia</dt>
          <dd className={cn("font-semibold tabular-nums", resumen.ganancia < 0 ? "text-rose-700" : "text-emerald-800")}>
            {formatMoney(resumen.ganancia)}
          </dd>
        </div>
      </dl>

      {resumen.unidadesSinCosto > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 rounded-lg px-3 py-2">
          {resumen.unidadesSinCosto} {resumen.unidadesSinCosto === 1 ? "unidad vendida" : "unidades vendidas"} sin
          costo registrado ({formatMoney(resumen.ingresoSinCosto)}): están en el ingreso pero no en la ganancia.
        </p>
      )}

      <ul className="divide-y divide-line border-y border-line text-sm">
        {resumen.productos.map((p) => (
          <li key={p.productoId} className="py-2">
            <div className="flex justify-between gap-3">
              <span className="font-medium break-words min-w-0">{p.descripcion}</span>
              <span
                className={cn(
                  "tabular-nums font-medium shrink-0",
                  p.ganancia < 0 ? "text-rose-700" : "text-emerald-800"
                )}
              >
                {p.unidades === p.unidadesSinCosto ? "—" : formatMoney(p.ganancia)}
              </span>
            </div>
            <p className="text-xs text-ink-muted tabular-nums">
              {p.unidades} {p.unidades === 1 ? "unidad" : "unidades"} · ingreso {formatMoney(p.ingreso)} · costo{" "}
              {formatMoney(p.costo)}
              {p.unidadesSinCosto > 0 && ` · ${p.unidadesSinCosto} sin costo`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
