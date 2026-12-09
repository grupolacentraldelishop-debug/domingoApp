"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Copy, Search, X } from "lucide-react";
import { unirMarcas } from "@/app/actions/marcas";
import { normalizarNombre, posiblesDuplicados, type ParDuplicado } from "@/lib/marcas";
import { cn, formatMoney } from "@/lib/utils";

export interface MarcaResumen {
  id: string;
  nombre: string;
  /** Ficha de Dominga (productos propios) */
  propia: boolean;
  espacios: { nombre: string; tipo: string }[];
  vendido: number;
}

// Pares que una admin marcó como "no son la misma"; se recuerdan en este celular
const CLAVE_DESCARTADOS = "dominga:marcas-no-duplicadas:v1";
const clavePar = (a: string, b: string) => [a, b].sort().join("|");

export function MarcasClient({ marcas }: { marcas: MarcaResumen[] }) {
  const [busqueda, setBusqueda] = useState("");
  const [descartados, setDescartados] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      const guardados = JSON.parse(localStorage.getItem(CLAVE_DESCARTADOS) ?? "[]") as string[];
      setDescartados(new Set(guardados));
    } catch {
      // sin datos guardados
    }
  }, []);

  function descartar(par: ParDuplicado<MarcaResumen>) {
    const next = new Set(descartados).add(clavePar(par.a.id, par.b.id));
    setDescartados(next);
    localStorage.setItem(CLAVE_DESCARTADOS, JSON.stringify(Array.from(next)));
  }

  const duplicados = posiblesDuplicados(marcas.filter((m) => !m.propia)).filter(
    (p) => !descartados.has(clavePar(p.a.id, p.b.id))
  );
  const termino = normalizarNombre(busqueda);
  const filtradas = termino ? marcas.filter((m) => normalizarNombre(m.nombre).includes(termino)) : marcas;

  return (
    <div className="space-y-6">
      {duplicados.length > 0 && (
        <section aria-labelledby="duplicados-titulo" className="card border-amber-200 bg-amber-50/40 space-y-3">
          <div>
            <h2 id="duplicados-titulo" className="text-lg flex items-center gap-2">
              <Copy className="w-4 h-4" aria-hidden />
              ¿Son la misma marca?
            </h2>
            <p className="text-sm text-ink-muted">
              Al unirlas queda una sola ficha con todos sus espacios. Las ventas y los nombres usados en cada espacio no cambian.
            </p>
          </div>
          <ul className="space-y-3">
            {duplicados.map((par) => (
              <ParDuplicadoItem key={clavePar(par.a.id, par.b.id)} par={par} onDescartar={() => descartar(par)} />
            ))}
          </ul>
        </section>
      )}

      <div>
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-subtle" aria-hidden />
          <input
            type="search"
            aria-label="Buscar marca"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="input pl-9 pr-11"
            placeholder="Buscar marca"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda("")}
              aria-label="Borrar búsqueda"
              className="btn-icon absolute right-0 top-1/2 -translate-y-1/2"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <p className="text-sm text-ink-muted mb-2" aria-live="polite">
          {filtradas.length} {filtradas.length === 1 ? "marca" : "marcas"}
        </p>
        <ul className="card p-0 divide-y divide-line">
          {filtradas.map((m) => (
            <li key={m.id}>
              <Link href={`/marcas/${m.id}`} className="flex items-center gap-3 px-4 py-3 min-h-touch hover:bg-cream-50">
                <div className="flex-1 min-w-0">
                  <p className="font-medium break-words">
                    {m.nombre}
                    {m.propia && <span className="ml-2 text-xs font-medium text-rose-800">Productos propios</span>}
                  </p>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {m.espacios.length === 0
                      ? "Sin espacios"
                      : m.espacios
                          .slice(0, 3)
                          .map((e) => (e.tipo === "vitrina" ? "Vitrina" : e.nombre))
                          .join(" · ") + (m.espacios.length > 3 ? ` · +${m.espacios.length - 3}` : "")}
                  </p>
                </div>
                <span className="text-sm tabular-nums shrink-0">{formatMoney(m.vendido)}</span>
                <ChevronRight className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ParDuplicadoItem({
  par,
  onDescartar,
}: {
  par: ParDuplicado<MarcaResumen>;
  onDescartar: () => void;
}) {
  const [eligiendo, setEligiendo] = useState(false);
  const [uniendo, setUniendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function unir(quedaId: string, seVaId: string) {
    setError(null);
    setUniendo(true);
    const res = await unirMarcas(seVaId, quedaId);
    setUniendo(false);
    if ("error" in res) setError(res.error ?? "No se pudo unir.");
  }

  return (
    <li className="rounded-lg border border-line bg-white p-3 space-y-2">
      <div className="grid grid-cols-2 gap-2 text-sm">
        {[par.a, par.b].map((m) => (
          <div key={m.id} className="min-w-0">
            <p className="font-medium break-words">{m.nombre}</p>
            <p className="text-xs text-ink-muted">
              {m.espacios.length} {m.espacios.length === 1 ? "espacio" : "espacios"} · {formatMoney(m.vendido)}
            </p>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink-muted">{par.motivo}</p>

      {eligiendo ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">¿Con qué nombre queda la ficha?</p>
          <div className="grid gap-2">
            <button className="btn-primary" disabled={uniendo} onClick={() => unir(par.a.id, par.b.id)}>
              {par.a.nombre}
            </button>
            <button className="btn-primary" disabled={uniendo} onClick={() => unir(par.b.id, par.a.id)}>
              {par.b.nombre}
            </button>
            <button className="btn-secondary" disabled={uniendo} onClick={() => setEligiendo(false)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button className={cn("btn-primary flex-1")} onClick={() => setEligiendo(true)}>
            Unir
          </button>
          <button className="btn-secondary flex-1" onClick={onDescartar}>
            No son la misma
          </button>
        </div>
      )}
      {error && <p className="alert-error" role="alert">{error}</p>}
    </li>
  );
}
