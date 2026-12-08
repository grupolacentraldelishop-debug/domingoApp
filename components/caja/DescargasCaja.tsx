"use client";

import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { descargarExcel, nombreArchivoSeguro, type Celda } from "@/lib/excel";
import { etiquetaDia } from "@/lib/caja";
import { formatDateTime } from "@/lib/utils";

export interface CierreExcel {
  dia: string;
  fondo_inicial: number;
  ventas_efectivo: number;
  ventas_tarjeta: number;
  ventas_transferencia: number;
  num_boletas: number;
  num_anuladas: number;
  efectivo_esperado: number;
  efectivo_contado: number;
  diferencia: number;
  nota: string | null;
  cerrado_at: string;
  cerrado_por_nombre: string | null;
}

export interface TransferenciaExcel {
  id: string;
  fecha: string;
  total_pvp: number;
  cliente: string;
  comprobante: string | null;
  vendedora: string | null;
  verificada_at: string | null;
  verificada_por_nombre: string | null;
}

interface Props {
  espacioNombre: string;
  cierres: CierreExcel[];
  transferencias: TransferenciaExcel[];
}

export function DescargasCaja({ espacioNombre, cierres, transferencias }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [generando, setGenerando] = useState<"cierres" | "transferencias" | null>(null);

  async function bajar(tipo: "cierres" | "transferencias") {
    setError(null);
    setGenerando(tipo);
    try {
      if (tipo === "cierres") {
        const filas: Celda[][] = [
          [
            "Día",
            "Fondo inicial",
            "Ventas efectivo",
            "Ventas tarjeta",
            "Ventas transferencia",
            "Total ventas",
            "Boletas",
            "Anuladas",
            "Debía haber en caja",
            "Efectivo contado",
            "Diferencia",
            "Nota",
            "Cerrado por",
            "Cerrado el",
          ],
          ...cierres.map((c) => [
            etiquetaDia(c.dia, { largo: true }),
            c.fondo_inicial,
            c.ventas_efectivo,
            c.ventas_tarjeta,
            c.ventas_transferencia,
            Math.round((c.ventas_efectivo + c.ventas_tarjeta + c.ventas_transferencia) * 100) / 100,
            c.num_boletas,
            c.num_anuladas,
            c.efectivo_esperado,
            c.efectivo_contado,
            c.diferencia,
            c.nota ?? "",
            c.cerrado_por_nombre ?? "",
            formatDateTime(c.cerrado_at),
          ]),
        ];
        await descargarExcel(`${nombreArchivoSeguro("cierres-caja", espacioNombre)}.xlsx`, [
          { nombre: "Cierres de caja", filas, anchos: [26, 12, 14, 14, 18, 12, 9, 9, 18, 15, 12, 32, 16, 22] },
        ]);
      } else {
        const filas: Celda[][] = [
          ["Fecha", "Boleta", "Monto", "Comprobante", "Cliente", "Vendedora", "Estado", "Verificada por", "Verificada el"],
          ...transferencias.map((t) => [
            formatDateTime(t.fecha),
            `#${t.id.slice(-6).toUpperCase()}`,
            t.total_pvp,
            t.comprobante ?? "",
            t.cliente,
            t.vendedora ?? "",
            t.verificada_at ? "Verificada" : "Por verificar",
            t.verificada_por_nombre ?? "",
            t.verificada_at ? formatDateTime(t.verificada_at) : "",
          ]),
        ];
        await descargarExcel(`${nombreArchivoSeguro("transferencias", espacioNombre)}.xlsx`, [
          { nombre: "Transferencias", filas, anchos: [22, 10, 10, 18, 24, 14, 14, 16, 22] },
        ]);
      }
    } catch {
      setError("No se pudo generar el archivo. Intenta de nuevo.");
    } finally {
      setGenerando(null);
    }
  }

  return (
    <section aria-labelledby="descargas-titulo" className="space-y-2">
      <h2 id="descargas-titulo" className="text-lg">
        Descargar en Excel
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => bajar("cierres")}
          disabled={cierres.length === 0 || generando !== null}
          className="btn-secondary disabled:opacity-50"
        >
          <FileSpreadsheet size={16} aria-hidden />
          {generando === "cierres" ? "Generando…" : `Cierres de caja (${cierres.length})`}
        </button>
        <button
          type="button"
          onClick={() => bajar("transferencias")}
          disabled={transferencias.length === 0 || generando !== null}
          className="btn-secondary disabled:opacity-50"
        >
          <FileSpreadsheet size={16} aria-hidden />
          {generando === "transferencias" ? "Generando…" : `Transferencias (${transferencias.length})`}
        </button>
      </div>
      {error && (
        <p className="alert-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
