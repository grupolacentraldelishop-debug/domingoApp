"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Repeat } from "lucide-react";
import { guardarGastoFijo } from "@/app/actions/gastos";
import { cn, formatMoney } from "@/lib/utils";
import type { Opcion } from "./tipos";

export interface FijoVista {
  id: string;
  nombre: string;
  monto: number;
  diaPago: number;
  categoriaId: string | null;
  categoria: string | null;
  desdeMes: string;
  cuotasTotal: number | null;
  activo: boolean;
  progreso: { pagadas: number; restantes: number; total: number; pagado: number; falta: number } | null;
}

export function GastosFijos({ fijos, categorias, mesActual }: { fijos: FijoVista[]; categorias: Opcion[]; mesActual: string }) {
  const [editando, setEditando] = useState<string | "nuevo" | null>(null);

  return (
    <section aria-labelledby="fijos-titulo" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="fijos-titulo" className="text-lg flex items-center gap-2">
          <Repeat className="w-4 h-4" aria-hidden />
          Gastos fijos
        </h2>
        {editando !== "nuevo" && (
          <button className="btn-secondary" onClick={() => setEditando("nuevo")}>
            <Plus size={16} aria-hidden />
            Nuevo
          </button>
        )}
      </div>
      <p className="text-sm text-ink-muted">Cada mes se generan solos como pendientes; tú los marcas como pagados.</p>

      {editando === "nuevo" && (
        <FijoForm categorias={categorias} mesActual={mesActual} onClose={() => setEditando(null)} />
      )}

      <ul className="card p-0 divide-y divide-line">
        {fijos.map((f) =>
          editando === f.id ? (
            <li key={f.id} className="p-2">
              <FijoForm fijo={f} categorias={categorias} mesActual={mesActual} onClose={() => setEditando(null)} />
            </li>
          ) : (
            <li key={f.id} className={cn("px-4 py-3 flex items-start gap-3", !f.activo && "opacity-60")}>
              <div className="flex-1 min-w-0">
                <p className="font-medium break-words">
                  {f.nombre}
                  {!f.activo && <span className="text-xs font-normal text-ink-muted"> · pausado</span>}
                </p>
                <p className="text-xs text-ink-muted">
                  {formatMoney(f.monto)} el día {f.diaPago} de cada mes
                  {f.categoria && ` · ${f.categoria}`}
                </p>
                {f.progreso && (
                  <div className="mt-1.5 space-y-1">
                    <div
                      className="h-1.5 rounded-full bg-cream-200 overflow-hidden"
                      role="progressbar"
                      aria-label={`Cuotas pagadas de ${f.nombre}`}
                      aria-valuenow={f.progreso.pagadas}
                      aria-valuemin={0}
                      aria-valuemax={f.progreso.total}
                    >
                      <div className="h-full bg-rose-700" style={{ width: `${(f.progreso.pagadas / f.progreso.total) * 100}%` }} />
                    </div>
                    <p className="text-xs">
                      {f.progreso.pagadas} de {f.progreso.total} cuotas pagadas · quedan {f.progreso.restantes} · falta{" "}
                      <strong className="tabular-nums">{formatMoney(f.progreso.falta)}</strong>
                    </p>
                  </div>
                )}
              </div>
              <button className="btn-icon" aria-label={`Editar ${f.nombre}`} onClick={() => setEditando(f.id)}>
                <Pencil size={16} />
              </button>
            </li>
          )
        )}
        {fijos.length === 0 && <li className="px-4 py-3 text-sm text-ink-muted">Sin gastos fijos.</li>}
      </ul>
    </section>
  );
}

function FijoForm({
  fijo,
  categorias,
  mesActual,
  onClose,
}: {
  fijo?: FijoVista;
  categorias: Opcion[];
  mesActual: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [nombre, setNombre] = useState(fijo?.nombre ?? "");
  const [monto, setMonto] = useState(fijo ? fijo.monto.toFixed(2) : "");
  const [dia, setDia] = useState(String(fijo?.diaPago ?? 1));
  const [categoriaId, setCategoriaId] = useState(fijo?.categoriaId ?? "");
  const [desde, setDesde] = useState(fijo?.desdeMes ?? mesActual);
  const [cuotas, setCuotas] = useState(fijo?.cuotasTotal ? String(fijo.cuotasTotal) : "");
  const [activo, setActivo] = useState(fijo?.activo ?? true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = Number(monto.replace(",", "."));
    if (isNaN(n) || n <= 0) return setError("Ingresa un monto mayor a cero");
    setGuardando(true);
    const res = await guardarGastoFijo(fijo?.id ?? null, {
      nombre,
      monto: n,
      diaPago: Number(dia),
      categoriaId: categoriaId || null,
      desdeMes: desde,
      cuotasTotal: cuotas.trim() ? Number(cuotas) : null,
      activo,
    });
    setGuardando(false);
    if ("error" in res) return setError(res.error ?? "No se pudo guardar.");
    router.refresh();
    onClose();
  }

  return (
    <form onSubmit={guardar} className="card space-y-3 border-rose-200">
      <p className="font-semibold">{fijo ? `Editar ${fijo.nombre}` : "Nuevo gasto fijo"}</p>
      <div>
        <label className="label" htmlFor="f-nombre">Nombre</label>
        <input id="f-nombre" className="input mt-1" maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Internet" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="f-monto">Monto mensual ($)</label>
          <input id="f-monto" inputMode="decimal" className="input mt-1" value={monto} onChange={(e) => setMonto(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="f-dia">Día de pago</label>
          <input id="f-dia" type="number" min={1} max={31} inputMode="numeric" className="input mt-1" value={dia} onChange={(e) => setDia(e.target.value)} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="f-desde">Desde el mes</label>
          <input id="f-desde" type="month" className="input mt-1" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="f-cuotas">N.º de cuotas</label>
          <input
            id="f-cuotas"
            type="number"
            min={1}
            inputMode="numeric"
            className="input mt-1"
            value={cuotas}
            onChange={(e) => setCuotas(e.target.value)}
            placeholder="Sin fin"
          />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="f-categoria">Categoría</label>
        <select id="f-categoria" className="input mt-1" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
          <option value="">Sin categoría</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre}</option>
          ))}
        </select>
      </div>
      {fijo && (
        <label className="flex items-center gap-2 min-h-touch text-sm">
          <input type="checkbox" className="w-5 h-5" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
          Activo (si lo pausas, deja de generarse cada mes)
        </label>
      )}
      {error && <p className="alert-error" role="alert">{error}</p>}
      <div className="flex gap-2 justify-end">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  );
}
