"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CloudOff, RefreshCw, X } from "lucide-react";
import {
  actualizarVenta,
  colaVaciaServidor,
  leerCola,
  quitarVenta,
  suscribirCola,
  type VentaPendiente,
} from "@/lib/cola-ventas";
import { sincronizarVentas } from "@/lib/sincronizar-ventas";
import { METODO_LABEL } from "@/lib/caja";
import { cn, formatDateTime, formatMoney } from "@/lib/utils";

const CADA_MS = 20_000;

// Vive en el layout de la app para que las ventas guardadas sin conexión se
// envíen aunque la vendedora esté en otra pantalla.
export function SincronizadorVentas() {
  const router = useRouter();
  const cola = useSyncExternalStore(suscribirCola, leerCola, colaVaciaServidor);
  const [online, setOnline] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [abierto, setAbierto] = useState(false);

  const pendientes = cola.filter((v) => v.estado === "pendiente");
  const revisar = cola.filter((v) => v.estado === "revisar");

  const sincronizar = useCallback(async () => {
    if (leerCola().every((v) => v.estado !== "pendiente")) return;
    setEnviando(true);
    try {
      const enviadas = await sincronizarVentas();
      if (enviadas > 0) router.refresh();
    } finally {
      setEnviando(false);
    }
  }, [router]);

  useEffect(() => {
    setOnline(navigator.onLine);
    const alVolver = () => {
      setOnline(true);
      void sincronizar();
    };
    const alCaer = () => setOnline(false);
    const alMostrar = () => document.visibilityState === "visible" && void sincronizar();
    window.addEventListener("online", alVolver);
    window.addEventListener("offline", alCaer);
    document.addEventListener("visibilitychange", alMostrar);
    void sincronizar();
    return () => {
      window.removeEventListener("online", alVolver);
      window.removeEventListener("offline", alCaer);
      document.removeEventListener("visibilitychange", alMostrar);
    };
  }, [sincronizar]);

  useEffect(() => {
    if (pendientes.length === 0) return;
    const t = setInterval(() => void sincronizar(), CADA_MS);
    return () => clearInterval(t);
  }, [pendientes.length, sincronizar]);

  if (cola.length === 0 && online) return null;

  let texto: string;
  if (revisar.length > 0) {
    texto = revisar.length === 1 ? "1 venta por revisar" : `${revisar.length} ventas por revisar`;
  } else if (pendientes.length > 0) {
    texto = pendientes.length === 1 ? "1 venta por enviar" : `${pendientes.length} ventas por enviar`;
  } else {
    texto = "Sin conexión";
  }

  return (
    <>
      <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 pointer-events-none">
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className={cn(
            "pointer-events-auto inline-flex items-center gap-2 min-h-touch px-4 rounded-full shadow-lg text-sm font-semibold border",
            revisar.length > 0
              ? "bg-red-50 border-red-300 text-red-800"
              : "bg-amber-50 border-amber-300 text-amber-900"
          )}
        >
          {revisar.length > 0 ? (
            <AlertTriangle className="w-4 h-4" aria-hidden />
          ) : enviando ? (
            <RefreshCw className="w-4 h-4 animate-spin" aria-hidden />
          ) : (
            <CloudOff className="w-4 h-4" aria-hidden />
          )}
          {texto}
          {!online && cola.length > 0 && <span className="font-normal">· sin conexión</span>}
        </button>
      </div>

      {abierto && (
        <PanelCola
          cola={cola}
          online={online}
          enviando={enviando}
          onEnviar={sincronizar}
          onClose={() => setAbierto(false)}
        />
      )}
    </>
  );
}

function PanelCola({
  cola,
  online,
  enviando,
  onEnviar,
  onClose,
}: {
  cola: readonly VentaPendiente[];
  online: boolean;
  enviando: boolean;
  onEnviar: () => Promise<void>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  function descartar(v: VentaPendiente) {
    if (
      window.confirm(
        `¿Descartar la venta de ${formatMoney(v.resumen.total)}? No se registrará y su stock no se descontará.`
      )
    ) {
      quitarVenta(v.id);
    }
  }

  function reintentar(v: VentaPendiente) {
    actualizarVenta(v.id, { estado: "pendiente", mensaje: undefined });
    void onEnviar();
  }

  const hayPendientes = cola.some((v) => v.estado === "pendiente");

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="cola-titulo"
      className="modal max-w-lg"
    >
      <div className="flex flex-col min-h-0 flex-1 overflow-hidden rounded-2xl">
        <div className="modal-header">
          <h2 id="cola-titulo" className="text-lg">
            Ventas guardadas en este celular
          </h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="btn-icon -mr-2">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body space-y-4">
          <p className="text-sm text-ink-muted">
            {online
              ? "Se envían solas en cuanto el servidor responde."
              : "No hay conexión. Se enviarán solas cuando vuelva el internet."}{" "}
            No cierres sesión ni borres los datos del navegador hasta que se envíen.
          </p>

          {cola.length === 0 && <p className="text-sm">No hay ventas pendientes.</p>}

          <ul className="space-y-3">
            {cola.map((v) => (
              <li
                key={v.id}
                className={cn(
                  "rounded-lg border px-3 py-3 text-sm space-y-2",
                  v.estado === "revisar" ? "border-red-200 bg-red-50" : "border-line bg-surface"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">
                      {formatDateTime(v.creadaAt)} · {METODO_LABEL[v.resumen.metodo] ?? v.resumen.metodo}
                    </p>
                    <p className={cn("text-xs", v.estado === "revisar" ? "text-red-800" : "text-ink-muted")}>
                      {v.estado === "revisar" ? "Por revisar" : "Por enviar"}
                      {v.intentos > 0 && ` · ${v.intentos} ${v.intentos === 1 ? "intento" : "intentos"}`}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatMoney(v.resumen.total)}</p>
                </div>
                <ul className="text-ink-muted">
                  {v.resumen.items.map((i, n) => (
                    <li key={n}>
                      {i.cantidad} × {i.descripcion}
                    </li>
                  ))}
                </ul>
                {v.estado === "pendiente" && v.mensaje && v.mensaje !== "Sin conexión" && (
                  <p className="text-amber-900">{v.mensaje}</p>
                )}
                {v.estado === "revisar" && (
                  <>
                    <p className="text-red-800" role="alert">
                      {v.mensaje}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => reintentar(v)} className="btn-secondary">
                        Volver a intentar
                      </button>
                      <button type="button" onClick={() => descartar(v)} className="btn-danger">
                        Descartar
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>

        {hayPendientes && (
          <div className="modal-footer">
            <button type="button" onClick={() => void onEnviar()} disabled={enviando} className="btn-primary">
              <RefreshCw size={16} className={cn(enviando && "animate-spin")} aria-hidden />
              {enviando ? "Enviando…" : "Enviar ahora"}
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
