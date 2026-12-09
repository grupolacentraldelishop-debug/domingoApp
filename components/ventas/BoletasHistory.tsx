"use client";

import { useState } from "react";
import { Receipt } from "lucide-react";
import type { BoletaConDetalle as Boleta } from "@/lib/boletas";
import { formatMoney, formatDateTime, cn } from "@/lib/utils";
import { BoletaDetalleModal } from "./BoletaDetalleModal";

const METODO_LABEL: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transf.",
};

interface Props {
  boletas: Boleta[];
  expositorMap: Map<string, string>;
  eventoId: string;
  emptyMessage?: string;
}

export function BoletasHistory({
  boletas,
  expositorMap,
  eventoId,
  emptyMessage = "Aún no hay ventas registradas.",
}: Props) {
  const [selected, setSelected] = useState<Boleta | null>(null);

  if (boletas.length === 0) {
    return (
      <div className="text-center py-8 text-ink-muted">
        <Receipt className="w-8 h-8 mx-auto mb-2 text-ink-subtle" aria-hidden />
        <p className="text-sm">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-2">
        {boletas.map((b) => {
          const anulada = b.estado === "anulada";
          return (
            <button
              key={b.id}
              onClick={() => setSelected(b)}
              className={cn(
                "card text-sm flex items-center justify-between gap-3 w-full text-left transition-colors hover:bg-cream-50",
                anulada && "bg-cream-50"
              )}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={cn("font-medium", anulada && "line-through text-ink-muted")}>
                    #{b.id.slice(-6).toUpperCase()}
                  </span>
                  <span className="text-xs bg-cream-200 px-1.5 py-0.5 rounded text-ink-muted">
                    {METODO_LABEL[b.metodo_pago] ?? b.metodo_pago}
                  </span>
                  {b.pide_factura && (
                    <span className="text-xs bg-peri-100 px-1.5 py-0.5 rounded text-peri-800">
                      Factura
                    </span>
                  )}
                  {b.metodo_pago === "transferencia" && !anulada && (
                    <span
                      className={cn(
                        "text-xs px-1.5 py-0.5 rounded font-medium",
                        b.verificada_at ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
                      )}
                    >
                      {b.verificada_at ? "Verificada" : "Por verificar"}
                    </span>
                  )}
                  {b.sin_conexion && (
                    <span className="text-xs bg-cream-200 px-1.5 py-0.5 rounded text-ink-muted">
                      Sin conexión
                    </span>
                  )}
                  {anulada && (
                    <span className="text-xs bg-red-100 px-1.5 py-0.5 rounded text-red-800 font-medium">
                      Anulada
                    </span>
                  )}
                </div>
                <p className="text-xs text-ink-subtle mt-0.5">
                  {b.cliente !== "Consumidor final" ? b.cliente : "Consumidor final"} ·{" "}
                  {b.profile_nombre ?? "—"}
                </p>
                {anulada && (
                  <p className="text-xs text-red-800 mt-0.5 line-clamp-2">
                    Motivo: {b.motivo_anulacion ?? "sin motivo registrado"}
                    {b.anulada_por_nombre && <> · {b.anulada_por_nombre}</>}
                  </p>
                )}
              </div>
              <div className="text-right shrink-0">
                <p className={cn("font-semibold", anulada && "line-through text-ink-muted")}>
                  {formatMoney(b.total_pvp)}
                </p>
                <p className="text-xs text-ink-subtle">{formatDateTime(b.fecha)}</p>
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <BoletaDetalleModal
          boleta={selected}
          eventoId={eventoId}
          expositorNombre={(id) => expositorMap.get(id) ?? "Marca"}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
