"use client";

import { useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Views } from "@/lib/supabase/types";
import { descargarExcel, type Celda } from "@/lib/excel";
import { METODO_LABEL } from "@/lib/caja";
import { formatDateTime } from "@/lib/utils";

type FacturacionRow = Views<"ventas_con_datos_facturacion">;

interface Props {
  rows: FacturacionRow[];
}

// Forma de cada ítem en la vista ventas_con_datos_facturacion
type Item = {
  descripcion?: string;
  cantidad?: number;
  pvp_unitario?: number;
  subtotal?: number;
  descuento?: number;
};

function itemsDe(r: FacturacionRow): Item[] {
  return Array.isArray(r.items) ? (r.items as Item[]) : [];
}

export function ExportCSV({ rows }: Props) {
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function excel() {
    setGenerando(true);
    setError(null);
    try {
      const datos = (r: FacturacionRow): Celda[] => [
        r.boleta_id ? `#${r.boleta_id.slice(-6).toUpperCase()}` : "",
        r.fecha ? formatDateTime(r.fecha) : "",
        r.cliente_identificacion ?? "",
        r.cliente_razon_social ?? "",
        r.cliente_email ?? "",
        r.cliente_direccion ?? "",
        r.cliente_telefono ?? "",
        METODO_LABEL[r.metodo_pago ?? ""] ?? r.metodo_pago ?? "",
      ];
      const encabezado = ["Boleta", "Fecha", "RUC / Cédula", "Razón social", "Email", "Dirección", "Teléfono", "Método de pago"];
      const boletas: Celda[][] = [
        [...encabezado, "Total"],
        ...rows.map((r) => [...datos(r), r.total_pvp ?? 0]),
      ];
      const detalle: Celda[][] = [
        [...encabezado, "Producto", "Cantidad", "Precio unitario", "Descuento", "Total"],
        ...rows.flatMap((r) =>
          itemsDe(r).map((i) => [
            ...datos(r),
            i.descripcion ?? "",
            i.cantidad ?? 0,
            i.pvp_unitario ?? 0,
            i.descuento ?? 0,
            i.subtotal ?? 0,
          ])
        ),
      ];
      const anchos = [10, 20, 16, 26, 26, 28, 14, 14];
      await descargarExcel(`ventas-facturacion-${new Date().toISOString().slice(0, 10)}.xlsx`, [
        { nombre: "Boletas", filas: boletas, anchos: [...anchos, 10] },
        { nombre: "Detalle", filas: detalle, anchos: [...anchos, 32, 9, 14, 11, 10] },
      ]);
    } catch {
      setError("No se pudo generar el archivo. Intenta de nuevo.");
    } finally {
      setGenerando(false);
    }
  }

  function download() {
    const headers = [
      "Boleta ID",
      "Fecha",
      "Identificación",
      "Razón Social",
      "Email",
      "Dirección",
      "Teléfono",
      "Método Pago",
      "Total PVP",
      "Items",
    ];

    const lines = rows.map((r) => {
      const items = itemsDe(r)
        .map((i) => {
          const desc = i.descuento ? ` (desc. $${i.descuento})` : "";
          return `${i.cantidad ?? 0}x ${i.descripcion ?? ""} $${i.subtotal ?? 0}${desc}`;
        })
        .join(" | ");
      return [
        r.boleta_id ?? "",
        r.fecha ?? "",
        r.cliente_identificacion ?? "",
        r.cliente_razon_social ?? "",
        r.cliente_email ?? "",
        r.cliente_direccion ?? "",
        r.cliente_telefono ?? "",
        r.metodo_pago ?? "",
        String(r.total_pvp ?? 0),
        items,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",");
    });

    const csv = [headers.join(","), ...lines].join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ventas-facturacion-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button onClick={excel} disabled={generando} className="btn-secondary disabled:opacity-50">
        <FileSpreadsheet size={15} aria-hidden />
        {generando ? "Generando…" : "Excel"}
      </button>
      <button onClick={download} className="btn-secondary">
        <Download size={15} aria-hidden />
        CSV
      </button>
      <span className="sr-only" aria-live="polite">
        {rows.length} {rows.length === 1 ? "boleta" : "boletas"}
      </span>
      {error && (
        <p className="alert-error w-full" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
