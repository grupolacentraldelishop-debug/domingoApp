"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { cambiarRol } from "@/app/actions/equipo";
import { ROL_LABEL, type Rol } from "@/lib/roles";
import { cn } from "@/lib/utils";

type Miembro = { id: string; nombre: string; email: string; rol: Rol };

const ROLES: Rol[] = ["admin", "vendedora", "pendiente"];

export function EquipoLista({ miembros, miId }: { miembros: Miembro[]; miId: string }) {
  return (
    <ul className="space-y-3">
      {miembros.map((m) => (
        <MiembroFila key={m.id} miembro={m} soyYo={m.id === miId} />
      ))}
    </ul>
  );
}

function MiembroFila({ miembro, soyYo }: { miembro: Miembro; soyYo: boolean }) {
  const [rol, setRol] = useState<Rol>(miembro.rol);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [pending, startTransition] = useTransition();
  const selectId = `rol-${miembro.id}`;

  function onChange(nuevo: Rol) {
    if (soyYo && nuevo !== "admin" && !confirm("Vas a quitarte el acceso de admin. ¿Continuar?")) return;
    const anterior = rol;
    setRol(nuevo);
    setError(null);
    setGuardado(false);
    startTransition(async () => {
      const res = await cambiarRol(miembro.id, nuevo);
      if (res.error) {
        setRol(anterior);
        setError(res.error);
      } else {
        setGuardado(true);
      }
    });
  }

  return (
    <li className={cn("card", rol === "pendiente" && "border-rose-300")}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="font-medium break-words">
            {miembro.nombre}
            {soyYo && <span className="ml-2 text-xs text-ink-muted">(tú)</span>}
          </p>
          <p className="text-sm text-ink-muted break-all">{miembro.email}</p>
        </div>
        <div className="sm:w-44">
          <label htmlFor={selectId} className="sr-only">
            Acceso de {miembro.nombre}
          </label>
          <div className="relative">
            <select
              id={selectId}
              value={rol}
              disabled={pending}
              onChange={(e) => onChange(e.target.value as Rol)}
              className="input"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROL_LABEL[r]}
                </option>
              ))}
            </select>
            {pending && (
              <Loader2
                className="w-4 h-4 animate-spin absolute right-8 top-1/2 -translate-y-1/2 text-ink-subtle"
                aria-hidden
              />
            )}
          </div>
        </div>
      </div>
      <p className="text-xs mt-2 min-h-[1rem]" aria-live="polite">
        {error ? (
          <span className="text-rose-700" role="alert">{error}</span>
        ) : guardado ? (
          <span className="text-emerald-700">Acceso actualizado</span>
        ) : null}
      </p>
    </li>
  );
}
