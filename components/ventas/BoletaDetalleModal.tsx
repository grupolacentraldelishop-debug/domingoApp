"use client";

import { useEffect, useRef, useState } from "react";
import { X, AlertTriangle, Ban } from "lucide-react";
import { anularBoleta } from "@/app/actions/ventas";
import { MOTIVOS_ANULACION, type BoletaConDetalle, type VentaBoleta } from "@/lib/boletas";
import { formatMoney, formatDateTime, cn } from "@/lib/utils";
import { TransferenciaVerificacion } from "./TransferenciaVerificacion";

type Boleta = BoletaConDetalle;
type Venta = VentaBoleta;

const METODO_LABEL: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

interface Props {
  boleta: Boleta;
  eventoId: string;
  expositorNombre: (id: string) => string;
  onClose: () => void;
}

export function BoletaDetalleModal({ boleta, eventoId, expositorNombre, onClose }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  function handleBackdrop(e: React.MouseEvent<HTMLDialogElement>) {
    if (e.target === dialogRef.current) onClose();
  }

  async function handleAnular() {
    setLoading(true);
    setError(null);
    const result = await anularBoleta(boleta.id, eventoId, motivo);
    setLoading(false);
    if (result.error) {
      setError(result.error);
    } else {
      onClose();
    }
  }

  const anulada = boleta.estado === "anulada";
  const unidades = boleta.ventas.reduce((n, v) => n + v.cantidad, 0);
  const motivoValido = motivo.trim().length >= 3;

  // Agrupar ventas por expositor
  const porExpositor = boleta.ventas.reduce<Record<string, Venta[]>>((acc, v) => {
    (acc[v.expositor_id] ??= []).push(v);
    return acc;
  }, {});

  return (
    <dialog
      ref={dialogRef}
      onClick={handleBackdrop}
      onClose={onClose}
      aria-labelledby="boleta-detalle-titulo"
      className="modal max-w-lg"
    >
      <div className="flex flex-col min-h-0 flex-1 overflow-hidden rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-line">
          <div className="flex items-center gap-2">
            <h2 id="boleta-detalle-titulo" className="font-sans font-semibold text-base">
              Boleta #{boleta.id.slice(-6).toUpperCase()}
            </h2>
            {anulada ? (
              <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-medium">
                Anulada
              </span>
            ) : (
              <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-medium">
                Activa
              </span>
            )}
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="btn-icon -mr-2">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 flex-1 overflow-y-auto">
          {anulada && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm space-y-1">
              <p className="flex items-center gap-2 font-medium text-red-800">
                <Ban className="w-4 h-4 shrink-0" aria-hidden />
                Venta anulada
              </p>
              <p className="text-ink">
                {boleta.anulada_at ? formatDateTime(boleta.anulada_at) : "Fecha no registrada"}
                {boleta.anulada_por_nombre && <> · por {boleta.anulada_por_nombre}</>}
              </p>
              <p className="text-ink">
                <span className="text-ink-muted">Motivo: </span>
                {boleta.motivo_anulacion ?? "Sin motivo registrado"}
              </p>
            </div>
          )}

          {/* Info general */}
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <p className="text-xs text-ink-subtle">Fecha</p>
              <p className="font-medium">{formatDateTime(boleta.fecha)}</p>
            </div>
            <div>
              <p className="text-xs text-ink-subtle">Método de pago</p>
              <p className="font-medium">{METODO_LABEL[boleta.metodo_pago] ?? boleta.metodo_pago}</p>
            </div>
            <div>
              <p className="text-xs text-ink-subtle">Cliente</p>
              <p className="font-medium">{boleta.cliente}</p>
            </div>
            {boleta.profile_nombre && (
              <div>
                <p className="text-xs text-ink-subtle">Registrado por</p>
                <p className="font-medium">{boleta.profile_nombre}</p>
              </div>
            )}
          </div>

          {boleta.metodo_pago === "transferencia" && !anulada && (
            <TransferenciaVerificacion
              boletaId={boleta.id}
              eventoId={eventoId}
              comprobante={boleta.comprobante}
              verificadaAt={boleta.verificada_at}
              verificadaPorNombre={boleta.verificada_por_nombre}
            />
          )}

          {/* Datos de factura */}
          {boleta.pide_factura && (
            <div className="bg-rose-50 rounded-lg px-4 py-3 text-sm space-y-1">
              <p className="text-xs font-medium text-rose-700 mb-1.5">Datos de factura</p>
              {boleta.cliente_razon_social && (
                <p><span className="text-ink-subtle">Razón social: </span>{boleta.cliente_razon_social}</p>
              )}
              {boleta.cliente_identificacion && (
                <p><span className="text-ink-subtle">RUC/CI: </span>{boleta.cliente_identificacion}</p>
              )}
              {boleta.cliente_email && (
                <p><span className="text-ink-subtle">Email: </span>{boleta.cliente_email}</p>
              )}
              {boleta.cliente_telefono && (
                <p><span className="text-ink-subtle">Teléfono: </span>{boleta.cliente_telefono}</p>
              )}
              {boleta.cliente_direccion && (
                <p><span className="text-ink-subtle">Dirección: </span>{boleta.cliente_direccion}</p>
              )}
            </div>
          )}

          {/* Ítems por marca */}
          <div>
            <p className="text-xs font-medium text-ink-subtle mb-2">Ítems</p>
            <div className="space-y-3">
              {Object.entries(porExpositor).map(([expId, ventas]) => (
                <div key={expId}>
                  <p className="text-xs text-ink-muted font-medium mb-1">{expositorNombre(expId)}</p>
                  <div className="space-y-1">
                    {ventas.map((v) => (
                      <div key={v.id} className="flex items-start justify-between text-sm">
                        <span className="text-ink">
                          {v.descripcion}
                          {v.cantidad > 1 && (
                            <span className="text-ink-muted ml-1">×{v.cantidad}</span>
                          )}
                          {v.descuento > 0 && (
                            <span className="block text-xs text-rose-800">
                              {v.promocion_nombre ?? "Promoción"}: −{formatMoney(v.descuento)}
                            </span>
                          )}
                        </span>
                        <span className="shrink-0 ml-2 text-right tabular-nums">
                          {v.descuento > 0 && (
                            <span className="block text-xs text-ink-muted line-through">
                              {formatMoney(v.pvp + v.descuento)}
                            </span>
                          )}
                          <span className="font-medium">{formatMoney(v.pvp)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Totales */}
          <div className="border-t border-line pt-3 space-y-1.5 text-sm">
            {boleta.total_descuento > 0 && (
              <>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Precio normal</span>
                  <span>{formatMoney(boleta.total_pvp + boleta.total_descuento)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-muted">Descuentos</span>
                  <span className="text-rose-800">−{formatMoney(boleta.total_descuento)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <span className="text-ink-muted">Margen marcas</span>
              <span>{formatMoney(boleta.total_marca)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Comisión Dominga</span>
              <span className="text-rose-700">{formatMoney(boleta.total_dominga)}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>{boleta.total_descuento > 0 ? "Total cobrado" : "Total PVP"}</span>
              <span>{formatMoney(boleta.total_pvp)}</span>
            </div>
          </div>

          {/* Anulación */}
          {!anulada && (
            <div className="border-t border-line pt-3">
              {!confirmando ? (
                <button
                  onClick={() => setConfirmando(true)}
                  className="btn-danger"
                >
                  Anular venta
                </button>
              ) : (
                <div className="bg-red-50 rounded-lg px-4 py-3 space-y-3">
                  <div className="flex gap-2 text-sm text-red-800">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
                    <p>
                      Se anulará la venta de {formatMoney(boleta.total_pvp)} y{" "}
                      {unidades === 1 ? "1 unidad vuelve" : `${unidades} unidades vuelven`} al stock.
                      No se puede deshacer.
                    </p>
                  </div>

                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium text-ink mb-1">Motivo de la anulación</legend>
                    <div className="flex flex-wrap gap-2">
                      {MOTIVOS_ANULACION.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setMotivo(m)}
                          aria-pressed={motivo === m}
                          className={cn(
                            "min-h-touch px-3 rounded-full border text-sm transition-colors",
                            motivo === m
                              ? "border-peri-700 bg-peri-700 text-white"
                              : "border-line-strong bg-surface text-ink hover:bg-cream-50"
                          )}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    <label htmlFor="motivo-anulacion" className="sr-only">
                      Motivo de la anulación
                    </label>
                    <textarea
                      id="motivo-anulacion"
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value)}
                      maxLength={300}
                      rows={2}
                      placeholder="Elige uno o escribe el motivo"
                      className="input resize-none"
                      required
                    />
                  </fieldset>

                  {error && <p className="text-sm text-red-800" role="alert">{error}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={handleAnular}
                      disabled={loading || !motivoValido}
                      className={cn(
                        "btn bg-red-700 text-white hover:bg-red-800",
                        (loading || !motivoValido) && "opacity-60 cursor-not-allowed"
                      )}
                    >
                      {loading ? "Anulando…" : "Confirmar anulación"}
                    </button>
                    <button
                      onClick={() => { setConfirmando(false); setError(null); setMotivo(""); }}
                      disabled={loading}
                      className="btn-secondary"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
