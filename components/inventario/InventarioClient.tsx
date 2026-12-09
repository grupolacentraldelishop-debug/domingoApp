"use client";

import { useMemo, useState } from "react";
import { Plus, Upload, Search, X, Sparkles } from "lucide-react";
import { Tables } from "@/lib/supabase/types";
import { ProductoCard } from "./ProductoCard";
import { ProductoFormModal, type ExpositorInventario } from "./ProductoFormModal";
import { BulkImportModal } from "./BulkImportModal";
import { aplicaAProducto, type Promo } from "@/lib/promociones";

type Expositor = ExpositorInventario;
type Producto = Tables<"productos">;

interface Props {
  eventoId: string;
  expositores: Expositor[];
  productos: Producto[];
  /** Promos encendidas (vigentes hoy o programadas) */
  promos: Promo[];
}

const TODAS = "todas";

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function InventarioClient({ eventoId, expositores, productos, promos }: Props) {
  const [marcaId, setMarcaId] = useState<string>(TODAS);
  const [busqueda, setBusqueda] = useState("");
  // null = cerrado; "propio" = producto propio sin marca elegida
  const [addModal, setAddModal] = useState<Expositor | "propio" | null>(null);
  const [importModal, setImportModal] = useState(false);

  const expositorMap = useMemo(() => new Map(expositores.map((e) => [e.id, e])), [expositores]);
  const conteoPorMarca = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of productos) m.set(p.expositor_id, (m.get(p.expositor_id) ?? 0) + 1);
    return m;
  }, [productos]);

  const termino = normalizar(busqueda.trim());
  const filtrados = productos.filter(
    (p) =>
      (marcaId === TODAS || p.expositor_id === marcaId) &&
      (!termino ||
        normalizar(p.descripcion).includes(termino) ||
        normalizar(p.codigo ?? "").includes(termino))
  );

  const marcaActiva = marcaId !== TODAS ? expositorMap.get(marcaId) ?? null : null;
  const grupos =
    marcaId === TODAS
      ? expositores
          .map((e) => ({ marca: e, items: filtrados.filter((p) => p.expositor_id === e.id) }))
          .filter((g) => g.items.length > 0)
      : marcaActiva
        ? [{ marca: marcaActiva, items: filtrados }]
        : [];

  return (
    <>
      <div className="card mb-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="filtro-marca" className="label">
              Marca
            </label>
            <select
              id="filtro-marca"
              value={marcaId}
              onChange={(e) => setMarcaId(e.target.value)}
              className="input mt-1"
            >
              <option value={TODAS}>Todas las marcas ({productos.length})</option>
              {expositores.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre} ({conteoPorMarca.get(e.id) ?? 0})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="buscar-producto" className="label">
              Buscar producto
            </label>
            <div className="relative mt-1">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-subtle"
                aria-hidden
              />
              <input
                id="buscar-producto"
                type="search"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Nombre o código"
                className="input pl-9 pr-11"
                autoComplete="off"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda("")}
                  className="btn-icon absolute right-0 top-1/2 -translate-y-1/2"
                  aria-label="Borrar búsqueda"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {marcaActiva && (
            <>
              <button className="btn-primary flex-1 sm:flex-none" onClick={() => setAddModal(marcaActiva)}>
                <Plus size={18} aria-hidden />
                Agregar
              </button>
              <button className="btn-secondary flex-1 sm:flex-none" onClick={() => setImportModal(true)}>
                <Upload size={18} aria-hidden />
                Importar
              </button>
            </>
          )}
          {!marcaActiva?.propio && (
            <button className="btn-secondary flex-1 sm:flex-none" onClick={() => setAddModal("propio")}>
              <Sparkles size={18} aria-hidden />
              Producto propio
            </button>
          )}
        </div>
      </div>

      <p className="text-sm text-ink-muted mb-3" aria-live="polite">
        {filtrados.length} {filtrados.length === 1 ? "producto" : "productos"}
        {termino && ` para “${busqueda.trim()}”`}
      </p>

      {grupos.length === 0 ? (
        <div className="text-center py-12 text-ink-muted">
          {termino
            ? "No hay productos que coincidan con la búsqueda."
            : marcaActiva
              ? "Esta marca no tiene productos aún."
              : "No hay productos en este evento todavía."}
          {marcaActiva && !termino && (
            <button
              className="btn-primary mt-4 mx-auto flex"
              onClick={() => setAddModal(marcaActiva)}
            >
              <Plus size={18} aria-hidden />
              Agregar primer producto
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {grupos.map(({ marca, items }) => (
            <section key={marca.id} aria-labelledby={marcaId === TODAS ? `marca-${marca.id}` : undefined}>
              {marcaId === TODAS && (
                <div className="flex items-center justify-between mb-2">
                  <h2
                    id={`marca-${marca.id}`}
                    className="text-sm font-sans font-semibold uppercase tracking-wide text-ink-muted"
                  >
                    {marca.nombre}
                    {marca.propio && (
                      <span className="ml-2 normal-case tracking-normal font-medium text-rose-800">· Propios</span>
                    )}
                  </h2>
                  <button
                    className="btn-secondary px-3"
                    onClick={() => setAddModal(marca)}
                    aria-label={`Agregar producto a ${marca.nombre}`}
                  >
                    <Plus size={16} aria-hidden /> Agregar
                  </button>
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                {items.map((p) => (
                  <ProductoCard
                    key={p.id}
                    producto={p}
                    eventoId={eventoId}
                    expositor={expositorMap.get(p.expositor_id) ?? null}
                    promos={promos.filter((pr) => aplicaAProducto(pr, p.id, p.expositor_id))}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {addModal && (
        <ProductoFormModal
          expositor={addModal === "propio" ? null : addModal}
          eventoId={eventoId}
          onClose={() => setAddModal(null)}
        />
      )}

      {importModal && marcaActiva && (
        <BulkImportModal
          expositor={marcaActiva}
          eventoId={eventoId}
          onClose={() => setImportModal(false)}
        />
      )}
    </>
  );
}
