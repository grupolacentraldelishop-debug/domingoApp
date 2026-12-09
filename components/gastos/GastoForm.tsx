"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Paperclip, X } from "lucide-react";
import { crearGasto } from "@/app/actions/gastos";
import { CUENTAS, type Cuenta } from "@/lib/gastos";
import { cn } from "@/lib/utils";
import type { Opcion } from "./tipos";
import { subirArchivoGasto } from "./subirArchivo";

interface Props {
  categorias: Opcion[];
  hoy: string;
  /** En Reportes de un evento: el gasto queda de ese evento */
  eventoFijo?: Opcion;
  eventos?: Opcion[];
  productos?: Opcion[];
  onClose: () => void;
}

export function GastoForm({ categorias, hoy, eventoFijo, eventos = [], productos = [], onClose }: Props) {
  const router = useRouter();
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(hoy);
  const [categoriaId, setCategoriaId] = useState("");
  const [ambito, setAmbito] = useState<"general" | "evento" | "producto">(eventoFijo ? "evento" : "general");
  const [eventoId, setEventoId] = useState(eventoFijo?.id ?? "");
  const [productoId, setProductoId] = useState("");
  const [pagado, setPagado] = useState(true);
  const [cuenta, setCuenta] = useState<Cuenta>("efectivo");
  const [nota, setNota] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = Number(monto.replace(",", "."));
    if (!concepto.trim()) return setError("Escribe la descripción");
    if (!monto.trim() || isNaN(n) || n <= 0) return setError("Ingresa un monto mayor a cero");
    setGuardando(true);
    const res = await crearGasto({
      concepto,
      monto: n,
      fecha,
      categoriaId: categoriaId || null,
      ambito,
      eventoId: ambito === "evento" ? eventoId || null : null,
      productoId: ambito === "producto" ? productoId || null : null,
      nota,
      pagado,
      cuenta: pagado ? cuenta : null,
    });
    if ("error" in res) {
      setGuardando(false);
      return setError(res.error ?? "No se pudo guardar el gasto.");
    }
    if (archivo && res.id) {
      const e2 = await subirArchivoGasto(res.id, archivo, ambito === "evento" ? eventoId : null);
      if (e2) {
        setGuardando(false);
        setError(`El gasto se guardó, pero el archivo no: ${e2} Puedes subirlo desde la lista.`);
        router.refresh();
        return;
      }
    }
    setGuardando(false);
    router.refresh();
    onClose();
  }

  return (
    <form onSubmit={guardar} className="card space-y-4 border-rose-200">
      <div className="flex items-start justify-between gap-2">
        <p className="font-semibold">Registrar gasto{eventoFijo ? ` de ${eventoFijo.nombre}` : ""}</p>
        <button type="button" className="btn-icon" aria-label="Cerrar" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      <div>
        <label className="label" htmlFor="g-concepto">Descripción</label>
        <input
          id="g-concepto"
          className="input mt-1"
          value={concepto}
          maxLength={200}
          onChange={(e) => setConcepto(e.target.value)}
          placeholder="Ej: Fundas kraft"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="g-monto">Monto ($)</label>
          <input id="g-monto" inputMode="decimal" className="input mt-1" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="0.00" />
        </div>
        <div>
          <label className="label" htmlFor="g-fecha">Fecha</label>
          <input id="g-fecha" type="date" max={hoy} className="input mt-1" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="g-categoria">Categoría</label>
        <select id="g-categoria" className="input mt-1" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
          <option value="">Sin categoría</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>{c.nombre}</option>
          ))}
        </select>
      </div>

      {!eventoFijo && (
        <div className="space-y-2">
          <label className="label" htmlFor="g-ambito">Corresponde a</label>
          <select
            id="g-ambito"
            className="input"
            value={ambito}
            onChange={(e) => setAmbito(e.target.value as typeof ambito)}
          >
            <option value="general">La Vitrina / Dominga en general</option>
            <option value="evento">Un evento</option>
            {productos.length > 0 && <option value="producto">Un producto propio</option>}
          </select>
          {ambito === "evento" && (
            <select aria-label="Evento" className="input" value={eventoId} onChange={(e) => setEventoId(e.target.value)}>
              <option value="">Elige el evento…</option>
              {eventos.map((ev) => (
                <option key={ev.id} value={ev.id}>{ev.nombre}</option>
              ))}
            </select>
          )}
          {ambito === "producto" && (
            <select aria-label="Producto propio" className="input" value={productoId} onChange={(e) => setProductoId(e.target.value)}>
              <option value="">Elige el producto…</option>
              {productos.map((p) => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
          )}
        </div>
      )}

      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="¿Ya está pagado?">
          {[
            { v: true, t: "Ya lo pagué" },
            { v: false, t: "Pendiente" },
          ].map((op) => (
            <button
              key={op.t}
              type="button"
              role="radio"
              aria-checked={pagado === op.v}
              onClick={() => setPagado(op.v)}
              className={cn(
                "min-h-touch rounded-lg border text-sm font-medium",
                pagado === op.v ? "border-rose-700 bg-rose-50 text-rose-800" : "border-line bg-white"
              )}
            >
              {op.t}
            </button>
          ))}
        </div>
        {pagado && (
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Salió de">
            {(["efectivo", "banco"] as const).map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={cuenta === c}
                onClick={() => setCuenta(c)}
                className={cn(
                  "min-h-touch rounded-lg border text-sm",
                  cuenta === c ? "border-rose-700 bg-rose-50 text-rose-800 font-medium" : "border-line bg-white"
                )}
              >
                Salió de {CUENTAS[c]?.toLowerCase()}
              </button>
            ))}
          </div>
        )}
      </div>

      <div>
        <label className="label" htmlFor="g-nota">Nota</label>
        <input id="g-nota" className="input mt-1" maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Opcional" />
      </div>

      <label className="btn-secondary cursor-pointer w-full sm:w-auto">
        <Paperclip size={16} aria-hidden />
        <span className="truncate">{archivo ? archivo.name : "Foto de la factura o recibo"}</span>
        <input
          type="file"
          accept="image/*,application/pdf"
          className="sr-only"
          onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
        />
      </label>

      {error && <p className="alert-error" role="alert">{error}</p>}
      <div className="flex gap-2 justify-end">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={guardando}>{guardando ? "Guardando…" : "Guardar gasto"}</button>
      </div>
    </form>
  );
}
