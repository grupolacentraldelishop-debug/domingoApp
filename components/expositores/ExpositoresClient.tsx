"use client";

import { useState } from "react";
import Link from "next/link";
import { BadgePercent, Plus } from "lucide-react";
import { Tables } from "@/lib/supabase/types";
import { ExpositorCard } from "./ExpositorCard";
import { ExpositorFormModal, type MarcaExistente } from "./ExpositorFormModal";

type ExpositorWithCount = Tables<"expositores"> & { productos: { id: string }[] };

type ModalState =
  | { type: "closed" }
  | { type: "create" }
  | { type: "edit"; expositor: Tables<"expositores"> };

interface Props {
  eventoId: string;
  expositores: ExpositorWithCount[];
  marcas: MarcaExistente[];
}

export function ExpositoresClient({ eventoId, expositores, marcas }: Props) {
  const [modal, setModal] = useState<ModalState>({ type: "closed" });

  return (
    <>
      <div className="flex flex-wrap justify-end gap-2 mb-4">
        <Link href={`/eventos/${eventoId}/promociones`} className="btn-secondary">
          <BadgePercent size={16} aria-hidden />
          Promociones
        </Link>
        <button className="btn-primary" onClick={() => setModal({ type: "create" })}>
          <Plus size={16} />
          Agregar marca
        </button>
      </div>

      {expositores.length === 0 ? (
        <div className="text-center py-16 text-ink-muted">
          <p className="text-base">Aún no hay marcas en este evento.</p>
          <button
            className="btn-primary mt-4"
            onClick={() => setModal({ type: "create" })}
          >
            <Plus size={16} />
            Agregar primera marca
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {expositores.map((e) => (
            <ExpositorCard
              key={e.id}
              expositor={e}
              productoCount={e.productos.length}
              eventoId={eventoId}
              onEdit={() => setModal({ type: "edit", expositor: e })}
            />
          ))}
        </div>
      )}

      {modal.type !== "closed" && (
        <ExpositorFormModal
          eventoId={eventoId}
          expositor={modal.type === "edit" ? modal.expositor : undefined}
          marcas={marcas}
          marcasEnEspacio={expositores.map((e) => e.marca_id)}
          onClose={() => setModal({ type: "closed" })}
        />
      )}
    </>
  );
}
