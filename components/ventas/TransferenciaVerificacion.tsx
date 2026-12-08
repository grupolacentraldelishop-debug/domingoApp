"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Clock } from "lucide-react";
import { verificarTransferencia } from "@/app/actions/ventas";
import { cn, formatDateTime } from "@/lib/utils";

interface Props {
  boletaId: string;
  eventoId: string;
  comprobante: string | null;
  verificadaAt: string | null;
  verificadaPorNombre: string | null;
}

// El estado se maneja localmente para que el cambio se vea al instante dentro
// de modales que trabajan con una copia de la boleta.
export function TransferenciaVerificacion(props: Props) {
  const [comprobante, setComprobante] = useState(props.comprobante ?? "");
  const [guardado, setGuardado] = useState(props.comprobante ?? "");
  const [verificada, setVerificada] = useState(
    props.verificadaAt ? { at: props.verificadaAt, por: props.verificadaPorNombre } : null
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const comprobanteId = `comprobante-${props.boletaId}`;

  function guardar(marcar: boolean) {
    setError(null);
    startTransition(async () => {
      const res = await verificarTransferencia(props.boletaId, props.eventoId, marcar, comprobante);
      if ("error" in res) {
        setError(res.error ?? "No se pudo guardar.");
        return;
      }
      setGuardado(comprobante.trim() || guardado);
      setVerificada(marcar ? { at: new Date().toISOString(), por: "ti" } : null);
    });
  }

  return (
    <div
      className={cn(
        "rounded-lg border px-3 py-3 space-y-2 text-sm",
        verificada ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"
      )}
    >
      <p className={cn("flex items-center gap-2 font-medium", verificada ? "text-emerald-800" : "text-amber-900")}>
        {verificada ? (
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden />
        ) : (
          <Clock className="w-4 h-4 shrink-0" aria-hidden />
        )}
        {verificada ? "Transferencia verificada" : "Transferencia por verificar"}
      </p>
      {verificada && (
        <p className="text-ink">
          {formatDateTime(verificada.at)}
          {verificada.por && <> · por {verificada.por}</>}
        </p>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex-1 min-w-[10rem]">
          <label htmlFor={comprobanteId} className="text-xs text-ink-muted">
            N.º de comprobante
          </label>
          <input
            id={comprobanteId}
            value={comprobante}
            onChange={(e) => setComprobante(e.target.value)}
            maxLength={60}
            autoComplete="off"
            placeholder="Sin número"
            className="input mt-0.5 bg-surface"
          />
        </div>
        {verificada ? (
          <div className="flex flex-wrap gap-2">
            {comprobante.trim() !== guardado && comprobante.trim() !== "" && (
              <button type="button" onClick={() => guardar(true)} disabled={pending} className="btn-secondary">
                Guardar número
              </button>
            )}
            <button type="button" onClick={() => guardar(false)} disabled={pending} className="btn-secondary">
              {pending ? "Guardando…" : "Quitar verificación"}
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => guardar(true)} disabled={pending} className="btn-primary">
            {pending ? "Guardando…" : "Marcar verificada"}
          </button>
        )}
      </div>
      {error && (
        <p className="text-sm text-red-800" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
