"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { X, Upload, AlertTriangle, Info, CheckCircle, Loader2 } from "lucide-react";
import { Tables } from "@/lib/supabase/types";
import { parsearIngreso, bulkCreateProductos, ParsedProducto } from "@/app/actions/importar";
import { aplicarDecisionIva, esValido, type ConflictoIva, type DecisionIva } from "@/lib/orden-ingreso";
import { calcularMargenes } from "@/lib/calculos";
import { formatMoney, cn } from "@/lib/utils";

type Expositor = Pick<Tables<"expositores">, "id" | "nombre" | "comision_dominga" | "tiene_iva">;

type Paso = "subir" | "procesando" | "revision" | "importando" | "listo";

// Vercel corta los requests de más de 4,5 MB
const MAX_BYTES = 3.9 * 1024 * 1024;
const LADO_MAX_FOTO = 2000;

/** Achica las fotos para que entren en el límite y se lean más rápido */
async function prepararArchivo(f: File): Promise<File> {
  const esImagen = f.type.startsWith("image/");
  const formatoOk = ["image/png", "image/jpeg", "image/webp"].includes(f.type);
  if (!esImagen || (formatoOk && f.size <= 1.5 * 1024 * 1024)) return f;
  const bmp = await createImageBitmap(f);
  const escala = Math.min(1, LADO_MAX_FOTO / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
  if (!blob) return f;
  return new File([blob], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

const mb = (n: number) => (n / 1024 / 1024).toFixed(1).replace(".", ",");
const celda = "block w-full bg-transparent border-b border-line hover:border-line-strong focus:border-peri-600 focus:outline-none px-0.5 py-1";
// Límite propio por si el servidor no responde: nunca dejar el "cargando" infinito
const ESPERA_MAX_MS = 75_000;
const NO_SE_PUDO_LEER = "No pudimos leer el documento. Intenta de nuevo o súbelo en Excel.";

const dosDecimales = (n: number) => n.toFixed(2).replace(".", ",");

/** Texto que crece hacia abajo en vez de cortarse */
function TextoCelda({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [props.value]);
  return <textarea ref={ref} rows={1} className={cn(celda, "resize-none overflow-hidden leading-snug", className)} {...props} />;
}

/** Precio con $ y dos decimales; al editar muestra el número tal cual */
function PrecioCelda({ valor, onCambio, label }: { valor: number | null; onCambio: (v: number | null) => void; label: string }) {
  const [texto, setTexto] = useState<string | null>(null);
  return (
    <div className={cn("flex items-center border-b", valor ? "border-line" : "border-amber-600")}>
      <span className="text-ink-muted" aria-hidden>$</span>
      <input
        inputMode="decimal"
        aria-label={label}
        placeholder="?"
        value={texto ?? (valor != null ? dosDecimales(valor) : "")}
        onFocus={() => setTexto(valor != null ? dosDecimales(valor) : "")}
        onChange={(e) => {
          setTexto(e.target.value);
          const n = Number(e.target.value.replace(/\./g, "").replace(",", "."));
          onCambio(e.target.value.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null);
        }}
        onBlur={() => setTexto(null)}
        className="w-full min-w-0 bg-transparent focus:outline-none px-0.5 py-1 text-right tabular-nums font-medium"
      />
    </div>
  );
}

interface Props {
  expositor: Expositor;
  eventoId: string;
  onClose: () => void;
}

export function BulkImportModal({ expositor, eventoId, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [paso, setPaso] = useState<Paso>("subir");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [notas, setNotas] = useState("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [productos, setProductos] = useState<ParsedProducto[]>([]);
  const [advertencias, setAdvertencias] = useState<string[]>([]);
  const [notasParser, setNotasParser] = useState("");
  const [creadosCount, setCreadosCount] = useState(0);
  // La orden trae un IVA distinto al de la marca: no se importa hasta que la admin decida
  const [conflictoIva, setConflictoIva] = useState<ConflictoIva | null>(null);
  const [decisionIva, setDecisionIva] = useState<DecisionIva | null>(null);
  const tieneIva = decisionIva === "cambiar" && conflictoIva ? conflictoIva.ordenConIva : expositor.tiene_iva;

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  function handleBackdrop(e: React.MouseEvent<HTMLDialogElement>) {
    if (e.target === dialogRef.current) onClose();
  }

  function handleFileSelect(file: File) {
    setArchivo(file);
    setError(null);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  }

  async function handleProcesar() {
    if (!archivo) return;
    setPaso("procesando");
    setError(null);

    let result: Awaited<ReturnType<typeof parsearIngreso>>;
    try {
      const listo = await prepararArchivo(archivo);
      if (listo.size > MAX_BYTES) {
        setError(`El archivo pesa ${mb(listo.size)} MB y el máximo es 3,9 MB. Si es un PDF, divídelo o súbelo en Excel.`);
        setPaso("subir");
        return;
      }
      const fd = new FormData();
      fd.append("archivo", listo);
      let reloj: ReturnType<typeof setTimeout> | undefined;
      const limite = new Promise<never>((_, rechazar) => {
        reloj = setTimeout(() => rechazar(new Error("tiempo agotado")), ESPERA_MAX_MS);
      });
      try {
        result = await Promise.race([
          parsearIngreso(fd, {
            nombre: expositor.nombre,
            tiene_iva: expositor.tiene_iva,
            comision_dominga: expositor.comision_dominga,
          }, notas),
          limite,
        ]);
      } finally {
        clearTimeout(reloj);
      }
    } catch {
      // El servidor cortó la lectura, no respondió a tiempo o se perdió la conexión
      result = { error: NO_SE_PUDO_LEER };
    }

    if ("error" in result) {
      setError(result.error);
      setPaso("subir");
      return;
    }

    setProductos(result.productos);
    setAdvertencias(result.advertencias);
    setNotasParser(result.notas);
    setConflictoIva(result.conflictoIva);
    setDecisionIva(null);
    setPaso("revision");
  }

  async function handleImportar() {
    const validos = productos.filter((p) => p.valido);
    if (validos.length === 0) return;

    setPaso("importando");
    let result: Awaited<ReturnType<typeof bulkCreateProductos>>;
    try {
      const ivaNuevo = decisionIva === "cambiar" && conflictoIva ? conflictoIva.ordenConIva : undefined;
      result = await bulkCreateProductos(validos, expositor.id, eventoId, ivaNuevo);
    } catch {
      result = { error: "Se perdió la conexión al crear los productos. Revisa el inventario antes de volver a intentar." };
    }

    if ("error" in result) {
      setError(result.error);
      setPaso("revision");
      return;
    }

    setCreadosCount(result.creados);
    setPaso("listo");
  }

  function handleReset() {
    setArchivo(null);
    setNotas("");
    setError(null);
    setProductos([]);
    setAdvertencias([]);
    setNotasParser("");
    setConflictoIva(null);
    setDecisionIva(null);
    setPaso("subir");
  }

  function decidirIva(d: DecisionIva) {
    setDecisionIva(d);
    setProductos((prev) => aplicarDecisionIva(prev, d).map((p) => ({ ...p, valido: esValido(p) })));
  }

  function updateProducto(idx: number, field: keyof ParsedProducto, value: string | number | null) {
    setProductos((prev) =>
      prev.map((p, i) => {
        if (i !== idx) return p;
        const updated = { ...p, [field]: value };
        updated.valido = esValido(updated);
        return updated;
      })
    );
  }

  function removeProducto(idx: number) {
    setProductos((prev) => prev.filter((_, i) => i !== idx));
  }

  const falta = conflictoIva !== null && decisionIva === null;
  const validCount = falta ? 0 : productos.filter((p) => p.valido).length;
  const ejemplo = productos.find((p) => p.opciones?.mantener != null && p.opciones.cambiar != null)?.opciones;
  const totales = productos.reduce(
    (t, p) => {
      t.cantidad += p.cantidad;
      if (!p.pvp) return t;
      const m = calcularMargenes(p.pvp, expositor.comision_dominga, tieneIva);
      t.margenMarca += m.margenMarca;
      t.margenDominga += m.margenDominga;
      t.base += m.precioBase;
      t.iva += m.ivaUnitario;
      t.pvp += p.pvp;
      t.valor += p.pvp * p.cantidad;
      return t;
    },
    { cantidad: 0, margenMarca: 0, margenDominga: 0, base: 0, iva: 0, pvp: 0, valor: 0 }
  );
  const warnCount = falta ? 0 : productos.filter((p) => !p.valido).length;

  return (
    <dialog
      ref={dialogRef}
      onClick={handleBackdrop}
      onClose={onClose}
      aria-labelledby="importar-titulo"
      className="modal max-w-2xl data-[revision=true]:max-w-6xl"
      data-revision={paso === "revision"}
    >
      <div className="flex flex-col min-h-0 flex-1 overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-line shrink-0">
          <div>
            <h2 id="importar-titulo" className="font-sans font-semibold">Importar inventario</h2>
            <p className="text-xs text-ink-muted">{expositor.nombre}</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="btn-icon -mr-2 shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-5 py-4">
          {/* ── PASO: SUBIR ── */}
          {paso === "subir" && (
            <div className="space-y-4">
              <p className="text-sm text-ink-muted">
                Sube la orden de ingreso en Excel y se lee tal cual. También puedes subir un CSV, un PDF o una foto: en ese caso Claude extrae los productos.
              </p>

              {/* Dropzone */}
              <div
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
                onClick={() => fileRef.current?.click()}
                className={cn(
                  "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors",
                  dragging ? "border-peri-500 bg-peri-50" : "border-line hover:border-peri-300 hover:bg-cream-50",
                  archivo && "border-emerald-400 bg-emerald-50"
                )}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept=".csv,.xlsx,.xls,.pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFileSelect(f);
                  }}
                />
                {archivo ? (
                  <div className="space-y-1">
                    <CheckCircle className="w-8 h-8 text-emerald-700 mx-auto" />
                    <p className="font-medium text-sm">{archivo.name}</p>
                    <p className="text-xs text-ink-muted">{(archivo.size / 1024).toFixed(1)} KB</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Upload className="w-8 h-8 text-ink-subtle mx-auto" />
                    <p className="text-sm font-medium">Arrastra aquí o haz clic para seleccionar</p>
                    <p className="text-xs text-ink-muted">Excel (.xlsx) · CSV · PDF · Foto</p>
                  </div>
                )}
              </div>

              {/* Notas */}
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1.5">
                  Notas de la orden <span className="font-normal">(opcional)</span>
                </label>
                <textarea
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  rows={2}
                  placeholder='Ej: "Los precios están sin IVA" · "Orden de ingreso mayo 2026"'
                  className="w-full text-sm rounded-lg border border-line px-3 py-2 focus:outline-none focus:ring-2 focus:ring-peri-600 resize-none"
                />
              </div>

              {error && (
                <p className="alert-error" role="alert">{error}</p>
              )}

              <button
                onClick={handleProcesar}
                disabled={!archivo}
                className={cn(
                  "btn-primary w-full justify-center",
                  !archivo && "opacity-40 cursor-not-allowed"
                )}
              >
                {error ? "Reintentar" : "Procesar documento →"}
              </button>
            </div>
          )}

          {/* ── PASO: PROCESANDO ── */}
          {(paso === "procesando" || paso === "importando") && (
            <div className="py-12 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-peri-600 mx-auto" />
              <p className="text-sm font-medium">
                {paso === "procesando" ? "Leyendo documento con IA…" : "Creando productos…"}
              </p>
              <p className="text-xs text-ink-muted">
                {paso === "procesando" ? "Una orden en Excel tarda segundos; un PDF o una foto, hasta un minuto." : ""}
              </p>
            </div>
          )}

          {/* ── PASO: REVISIÓN ── */}
          {paso === "revision" && (
            <div className="space-y-4">
              {/* Notas del parser */}
              {notasParser && (
                <div className="flex gap-2 bg-peri-50 text-peri-800 rounded-lg px-4 py-3 text-sm">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <p>{notasParser}</p>
                </div>
              )}

              {/* Advertencias */}
              {advertencias.length > 0 && (
                <div className="bg-amber-50 rounded-lg px-4 py-3 text-sm space-y-1">
                  <div className="flex gap-2 text-amber-800 font-medium mb-1">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    Advertencias
                  </div>
                  <ul className="space-y-0.5 text-amber-700 list-disc list-inside">
                    {advertencias.map((a, i) => <li key={i}>{a}</li>)}
                  </ul>
                </div>
              )}

              {conflictoIva && (
                <DecisionIvaCard
                  marca={expositor.nombre}
                  marcaConIva={expositor.tiene_iva}
                  ordenConIva={conflictoIva.ordenConIva}
                  ejemplo={ejemplo}
                  decision={decisionIva}
                  onDecidir={decidirIva}
                />
              )}

              {/* Tabla: mismas columnas y orden que la orden de ingreso */}
              {!falta && (
              <div className="overflow-x-auto -mx-5 px-5">
                <table className={cn("w-full text-sm", tieneIva ? "min-w-[1080px]" : "min-w-[900px]")}>
                  <thead>
                    <tr className="text-left text-xs text-ink-muted border-b border-line align-bottom">
                      <th className="py-2 pr-2 w-6"><span className="sr-only">Estado</span></th>
                      <th className="py-2 pr-3 w-10">Item</th>
                      <th className="py-2 pr-3 min-w-[170px]">Código</th>
                      <th className="py-2 pr-3 min-w-[180px]">Foto/descripción</th>
                      <th className="py-2 pr-3 min-w-[150px]">Nombre</th>
                      <th className="py-2 pr-3 w-20 text-right">Cantidad</th>
                      <th className="py-2 pr-3 w-24 text-right">Margen marca {100 - expositor.comision_dominga}%</th>
                      <th className="py-2 pr-3 w-24 text-right">Margen Dominga {expositor.comision_dominga}%</th>
                      {tieneIva && (
                        <>
                          <th className="py-2 pr-3 w-24 text-right">Precio sin IVA</th>
                          <th className="py-2 pr-3 w-20 text-right">IVA</th>
                        </>
                      )}
                      <th className="py-2 pr-3 w-28 text-right">{tieneIva ? "PVP + IVA" : "PVP"}</th>
                      <th className="py-2 w-10"><span className="sr-only">Quitar</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {productos.map((p, i) => {
                      const m = p.pvp ? calcularMargenes(p.pvp, expositor.comision_dominga, tieneIva) : null;
                      const fila = `fila ${i + 1}`;
                      return (
                        <tr key={i} className={cn("align-top", !p.valido && "bg-amber-50")}>
                          <td className="py-2.5 pr-2">
                            {p.valido ? (
                              <span className="text-emerald-700" aria-label="Lista">✓</span>
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-700" aria-label="Falta nombre o precio" />
                            )}
                          </td>
                          <td className="py-2.5 pr-3 tabular-nums text-ink-muted">{i + 1}</td>
                          <td className="py-1.5 pr-3">
                            <TextoCelda
                              value={p.codigo ?? ""}
                              onChange={(e) => updateProducto(i, "codigo", e.target.value || null)}
                              placeholder="—"
                              aria-label={`Código, ${fila}`}
                            />
                          </td>
                          <td className="py-1.5 pr-3">
                            <TextoCelda
                              value={p.detalle}
                              onChange={(e) => updateProducto(i, "detalle", e.target.value)}
                              aria-label={`Foto/descripción, ${fila}`}
                            />
                          </td>
                          <td className="py-1.5 pr-3">
                            <TextoCelda
                              value={p.nombre}
                              onChange={(e) => updateProducto(i, "nombre", e.target.value)}
                              aria-label={`Nombre, ${fila}`}
                              className={cn(!p.nombre && !p.detalle && "border-amber-600")}
                            />
                          </td>
                          <td className="py-1.5 pr-3">
                            <input
                              type="number"
                              inputMode="numeric"
                              value={p.cantidad}
                              min={1}
                              step={1}
                              aria-label={`Cantidad, ${fila}`}
                              onChange={(e) => {
                                const v = parseInt(e.target.value, 10);
                                if (!isNaN(v) && v > 0) updateProducto(i, "cantidad", v);
                              }}
                              className={cn(celda, "text-right tabular-nums")}
                            />
                          </td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">{m ? formatMoney(m.margenMarca) : "—"}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums">{m ? formatMoney(m.margenDominga) : "—"}</td>
                          {tieneIva && (
                            <>
                              <td className="py-2.5 pr-3 text-right tabular-nums">{m ? formatMoney(m.precioBase) : "—"}</td>
                              <td className="py-2.5 pr-3 text-right tabular-nums">{m ? formatMoney(m.ivaUnitario) : "—"}</td>
                            </>
                          )}
                          <td className="py-1.5 pr-3">
                            <PrecioCelda
                              valor={p.pvp}
                              onCambio={(v) => updateProducto(i, "pvp", v)}
                              label={`${tieneIva ? "PVP + IVA" : "PVP"} en dólares, ${fila}`}
                            />
                          </td>
                          <td className="py-0.5">
                            <button
                              onClick={() => removeProducto(i)}
                              className="btn-icon hover:text-rose-700"
                              aria-label={`Quitar ${fila}`}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {productos.length > 0 && (
                    <tfoot>
                      {/* Igual que la fila TOTAL del Excel: suma de cada columna */}
                      <tr className="border-t-2 border-line-strong font-semibold tabular-nums">
                        <td />
                        <td />
                        <td />
                        <td />
                        <td className="py-2.5 pr-3">TOTAL</td>
                        <td className="py-2.5 pr-3 text-right">{totales.cantidad}</td>
                        <td className="py-2.5 pr-3 text-right">{formatMoney(totales.margenMarca)}</td>
                        <td className="py-2.5 pr-3 text-right">{formatMoney(totales.margenDominga)}</td>
                        {tieneIva && (
                          <>
                            <td className="py-2.5 pr-3 text-right">{formatMoney(totales.base)}</td>
                            <td className="py-2.5 pr-3 text-right">{formatMoney(totales.iva)}</td>
                          </>
                        )}
                        <td className="py-2.5 pr-3 text-right">{formatMoney(totales.pvp)}</td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
              )}
              {!falta && (
              <p className="text-xs text-ink-muted">
                Los montos son por unidad, como en el Excel. Valor total de la mercadería (PVP × cantidad):{" "}
                <span className="font-medium text-ink tabular-nums">{formatMoney(totales.valor)}</span>. Se guarda como “Nombre – Foto/descripción”.
              </p>
              )}

              {productos.length === 0 && (
                <p className="text-sm text-ink-muted text-center py-4">
                  No hay productos para importar.
                </p>
              )}

              {error && (
                <p className="alert-error" role="alert">{error}</p>
              )}
            </div>
          )}

          {/* ── PASO: LISTO ── */}
          {paso === "listo" && (
            <div className="py-12 text-center space-y-3">
              <CheckCircle className="w-10 h-10 text-emerald-700 mx-auto" />
              <p className="font-semibold">
                {creadosCount} {creadosCount === 1 ? "producto importado" : "productos importados"}
              </p>
              <p className="text-sm text-ink-muted">Para {expositor.nombre}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        {(paso === "revision" || paso === "listo") && (
          <div className="px-5 py-4 border-t border-line shrink-0 flex flex-wrap items-center justify-between gap-3">
            {paso === "revision" && (
              <>
                <div className="text-xs text-ink-muted">
                  {falta && <span className="text-amber-700">Elige qué hacer con el IVA</span>}
                  {validCount > 0 && <span className="text-emerald-700 font-medium">{validCount} listos</span>}
                  {validCount > 0 && warnCount > 0 && <span className="mx-1">·</span>}
                  {warnCount > 0 && <span className="text-amber-700">{warnCount} con advertencias</span>}
                </div>
                <div className="flex gap-2 ml-auto">
                  <button onClick={handleReset} className="btn-secondary text-sm whitespace-nowrap">
                    ← Volver
                  </button>
                  <button
                    onClick={handleImportar}
                    disabled={validCount === 0}
                    className={cn("btn-primary text-sm whitespace-nowrap", validCount === 0 && "opacity-40 cursor-not-allowed")}
                  >
                    Importar {validCount > 0 ? `${validCount} productos` : ""} →
                  </button>
                </div>
              </>
            )}
            {paso === "listo" && (
              <>
                <button onClick={handleReset} className="btn-secondary text-sm whitespace-nowrap">
                  Importar otra orden
                </button>
                <button onClick={onClose} className="btn-primary text-sm">
                  Cerrar
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}

const precio = (n: number) => `$${n.toFixed(2).replace(".", ",")}`;

/** Pregunta qué hacer cuando la orden no trae el mismo IVA que tiene la marca */
function DecisionIvaCard({
  marca,
  marcaConIva,
  ordenConIva,
  ejemplo,
  decision,
  onDecidir,
}: {
  marca: string;
  marcaConIva: boolean;
  ordenConIva: boolean;
  ejemplo: { mantener: number | null; cambiar: number | null } | undefined;
  decision: DecisionIva | null;
  onDecidir: (d: DecisionIva) => void;
}) {
  const conSin = (iva: boolean) => (iva ? "con IVA" : "sin IVA");
  const opciones: { valor: DecisionIva; titulo: string; detalle: string }[] = [
    {
      valor: "mantener",
      titulo: `${marca} sigue ${conSin(marcaConIva)}: corregir los precios de la orden`,
      detalle:
        (marcaConIva ? "Se suma el 15% de IVA a cada precio." : "Se ingresa cada precio sin el IVA.") +
        (ejemplo?.mantener != null && ejemplo.cambiar != null ? ` Ej.: ${precio(ejemplo.cambiar)} pasa a ${precio(ejemplo.mantener)}.` : ""),
    },
    {
      valor: "cambiar",
      titulo: `Cambiar ${marca} a ${conSin(ordenConIva)}: usar los precios de la orden`,
      detalle:
        `Los precios quedan como vienen. ${marca} pasa a ${conSin(ordenConIva)} en este espacio y en su ficha; ` +
        "los productos que ya tenga aquí mantienen su precio y solo se recalcula el desglose de IVA.",
    },
  ];

  return (
    <fieldset className="rounded-lg border-2 border-amber-300 bg-amber-50 px-4 py-3 space-y-3">
      <legend className="sr-only">Qué hacer con el IVA de la orden</legend>
      <div className="flex gap-2 text-sm text-amber-900">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <p>
          <span className="font-semibold">
            {marca} está registrada {conSin(marcaConIva)}, pero la orden trae los precios {conSin(ordenConIva)}.
          </span>{" "}
          Confirma con la marca cuál es la correcta y elige qué hacer. Si no estás segura, vuelve atrás y consúltalo antes de importar.
        </p>
      </div>
      <div className="space-y-2">
        {opciones.map((o) => (
          <label
            key={o.valor}
            className={cn(
              "flex gap-3 rounded-lg border bg-white px-3 py-2.5 cursor-pointer min-h-touch",
              decision === o.valor ? "border-peri-600 ring-1 ring-peri-600" : "border-line hover:border-peri-300"
            )}
          >
            <input
              type="radio"
              name="decision-iva"
              value={o.valor}
              checked={decision === o.valor}
              onChange={() => onDecidir(o.valor)}
              className="mt-1 accent-peri-600"
            />
            <span className="text-sm">
              <span className="font-medium text-ink block">{o.titulo}</span>
              <span className="text-ink-muted">{o.detalle}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
