"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { limpiarRegistroAntiguo } from "@/app/actions/registro-admin";

export function LimpiarRegistro({ antiguos }: { antiguos: number }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (antiguos === 0) return null;
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`¿Borrar ${antiguos} ${antiguos === 1 ? "registro" : "registros"} de hace más de 30 días?`)) return;
          start(async () => {
            const r = await limpiarRegistroAntiguo();
            setError(r.error ?? null);
          });
        }}
        className="btn-secondary"
      >
        <Trash2 size={16} aria-hidden />
        {pending ? "Borrando…" : `Borrar los de más de 30 días (${antiguos})`}
      </button>
      {error && <p className="alert-error mt-2" role="alert">{error}</p>}
    </div>
  );
}
