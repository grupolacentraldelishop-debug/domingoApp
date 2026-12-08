"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { cambiarEstadoPromocion, eliminarPromocion } from "@/app/actions/promociones";
import { describirPromo, describirVigencia, estadoPromo, type Promo } from "@/lib/promociones";
import { cn } from "@/lib/utils";
import { PromocionFormModal, type MarcaConProductos } from "./PromocionFormModal";

const ESTADO: Record<ReturnType<typeof estadoPromo>, { label: string; className: string }> = {
  activa: { label: "Activa hoy", className: "bg-emerald-50 text-emerald-800" },
  fuera_de_dia: { label: "Hoy no aplica", className: "bg-cream-200 text-ink-muted" },
  programada: { label: "Programada", className: "bg-amber-50 text-amber-800" },
  pausada: { label: "Pausada", className: "bg-cream-200 text-ink-muted" },
  vencida: { label: "Vencida", className: "bg-cream-200 text-ink-muted" },
};

type Modal = { tipo: "cerrado" } | { tipo: "nueva" } | { tipo: "editar"; promo: Promo };

interface Props {
  eventoId: string;
  marcas: MarcaConProductos[];
  promos: Promo[];
}

export function PromocionesClient({ eventoId, marcas, promos }: Props) {
  const [modal, setModal] = useState<Modal>({ tipo: "cerrado" });
  const conPromos = marcas.filter((m) => promos.some((p) => p.expositorId === m.id));

  if (marcas.length === 0) {
    return (
      <p className="text-center text-ink-muted py-16">
        Primero agrega marcas a este espacio para crear promociones.
      </p>
    );
  }

  return (
    <>
      <div className="flex justify-end mb-4">
        <button className="btn-primary" onClick={() => setModal({ tipo: "nueva" })}>
          <Plus size={16} aria-hidden />
          Nueva promoción
        </button>
      </div>

      {promos.length === 0 ? (
        <div className="text-center py-16 text-ink-muted">
          <p>Aún no hay promociones en este espacio.</p>
          <p className="text-sm mt-1">Ej.: «2do a mitad de precio», «3x2» o «3 por $20».</p>
        </div>
      ) : (
        <div className="space-y-6">
          {conPromos.map((m) => (
            <section key={m.id}>
              <h2 className="text-lg mb-2">{m.nombre}</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {promos
                  .filter((p) => p.expositorId === m.id)
                  .map((p) => (
                    <PromoCard
                      key={p.id}
                      promo={p}
                      eventoId={eventoId}
                      totalProductos={m.productos.length}
                      onEdit={() => setModal({ tipo: "editar", promo: p })}
                    />
                  ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {modal.tipo !== "cerrado" && (
        <PromocionFormModal
          eventoId={eventoId}
          marcas={marcas}
          promo={modal.tipo === "editar" ? modal.promo : undefined}
          onClose={() => setModal({ tipo: "cerrado" })}
        />
      )}
    </>
  );
}

function PromoCard({
  promo,
  eventoId,
  totalProductos,
  onEdit,
}: {
  promo: Promo;
  eventoId: string;
  totalProductos: number;
  onEdit: () => void;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const estado = ESTADO[estadoPromo(promo)];
  const vigencia = describirVigencia(promo);
  const mecanica = describirPromo(promo);

  async function ejecutar(accion: () => Promise<{ error?: string } | { success: boolean }>) {
    setError(null);
    setOcupado(true);
    const res = await accion();
    setOcupado(false);
    if ("error" in res && res.error) setError(res.error);
  }

  return (
    <div className={cn("card flex flex-col gap-2", !promo.activa && "bg-cream-50")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold break-words">{promo.nombre}</h3>
          {promo.nombre !== mecanica && <p className="text-sm text-ink-muted">{mecanica}</p>}
        </div>
        <span className={cn("shrink-0 text-xs px-2 py-0.5 rounded-full font-medium", estado.className)}>
          {estado.label}
        </span>
      </div>

      <ul className="text-sm text-ink-muted space-y-0.5">
        <li>
          {promo.todosLosProductos
            ? "Todos los productos de la marca"
            : `${promo.productoIds.length} de ${totalProductos} productos`}
          {promo.tipo !== "porcentaje" && !promo.combinable && " · mismo producto"}
        </li>
        {vigencia && <li>{vigencia}</li>}
      </ul>

      {error && <p className="alert-error" role="alert">{error}</p>}

      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line mt-auto">
        {confirmarBorrar ? (
          <>
            <span className="text-sm flex-1">¿Eliminar esta promo? Las ventas ya hechas no cambian.</span>
            <button className="btn-secondary" onClick={() => setConfirmarBorrar(false)} disabled={ocupado}>
              No
            </button>
            <button
              className="btn-danger"
              disabled={ocupado}
              onClick={() => ejecutar(() => eliminarPromocion(promo.id, eventoId))}
            >
              Sí, eliminar
            </button>
          </>
        ) : (
          <>
            <button
              className="btn-secondary flex-1"
              disabled={ocupado}
              onClick={() => ejecutar(() => cambiarEstadoPromocion(promo.id, eventoId, !promo.activa))}
            >
              {promo.activa ? "Pausar" : "Activar"}
            </button>
            <button className="btn-icon" onClick={onEdit} aria-label={`Editar ${promo.nombre}`}>
              <Pencil size={18} />
            </button>
            <button
              className="btn-icon text-rose-700 hover:bg-rose-50 hover:text-rose-800"
              onClick={() => setConfirmarBorrar(true)}
              aria-label={`Eliminar ${promo.nombre}`}
            >
              <Trash2 size={18} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
