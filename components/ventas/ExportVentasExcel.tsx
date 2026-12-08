"use client";

import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import type { BoletaConDetalle } from "@/lib/boletas";
import { METODO_LABEL } from "@/lib/caja";
import { descargarExcel, nombreArchivoSeguro, type Celda } from "@/lib/excel";
import { formatDateTime } from "@/lib/utils";

interface Props {
  boletas: BoletaConDetalle[];
  marcas: Record<string, string>;
  espacioNombre: string;
}

// Una fila por producto vendido, con los datos de su boleta
export function ExportVentasExcel({ boletas, marcas, espacioNombre }: Props) {
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function bajar() {
    setGenerando(true);
    setError(null);
    try {
      const filas: Celda[][] = [
        [
          "Fecha",
          "Boleta",
          "Estado",
          "Método de pago",
          "Comprobante",
          "Transferencia",
          "Vendedora",
          "Cliente",
          "Marca",
          "Producto",
          "Cantidad",
          "Precio unitario",
          "Descuento",
          "Promoción",
          "Total cobrado",
          "Para la marca",
          "Para Dominga",
          "Motivo de anulación",
        ],
      ];
      for (const b of boletas) {
        const anulada = b.estado === "anulada";
        for (const v of b.ventas) {
          filas.push([
            formatDateTime(b.fecha),
            `#${b.id.slice(-6).toUpperCase()}`,
            anulada ? "Anulada" : "Activa",
            METODO_LABEL[b.metodo_pago] ?? b.metodo_pago,
            b.comprobante ?? "",
            b.metodo_pago === "transferencia" && !anulada
              ? b.verificada_at
                ? "Verificada"
                : "Por verificar"
              : "",
            b.profile_nombre ?? "",
            b.cliente,
            marcas[v.expositor_id] ?? "",
            v.descripcion,
            v.cantidad,
            v.pvp_unitario,
            v.descuento,
            v.promocion_nombre ?? "",
            v.pvp,
            v.margen_marca,
            v.margen_dominga,
            b.motivo_anulacion ?? "",
          ]);
        }
      }
      await descargarExcel(`${nombreArchivoSeguro("ventas", espacioNombre)}.xlsx`, [
        {
          nombre: "Ventas",
          filas,
          anchos: [20, 10, 9, 14, 16, 14, 14, 22, 22, 32, 9, 14, 11, 24, 13, 13, 13, 28],
        },
      ]);
    } catch {
      setError("No se pudo generar el archivo. Intenta de nuevo.");
    } finally {
      setGenerando(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={bajar}
        disabled={generando || boletas.length === 0}
        className="btn-secondary w-full sm:w-auto disabled:opacity-50"
      >
        <FileSpreadsheet size={16} aria-hidden />
        {generando ? "Generando…" : "Descargar en Excel"}
      </button>
      {error && (
        <p className="alert-error mt-2" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
