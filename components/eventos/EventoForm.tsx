"use client";

import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { Loader2, CalendarDays, Store } from "lucide-react";
import { createEvento, type EventoFormState } from "@/app/actions/eventos";
import type { TipoEspacio } from "@/lib/roles";
import { cn } from "@/lib/utils";

const initial: EventoFormState = {};

const TIPOS: { value: TipoEspacio; label: string; desc: string; icon: typeof Store }[] = [
  { value: "evento", label: "Evento", desc: "Pop-up temporal con fecha de inicio y fin", icon: CalendarDays },
  { value: "vitrina", label: "Vitrina", desc: "Espacio permanente, sin fecha de cierre", icon: Store },
];

export function EventoForm() {
  const [state, action] = useFormState(createEvento, initial);
  const [tipo, setTipo] = useState<TipoEspacio>("evento");
  const esVitrina = tipo === "vitrina";

  return (
    <form action={action} className="card space-y-4">
      <fieldset>
        <legend className="label mb-2">Tipo de espacio</legend>
        <div className="grid grid-cols-2 gap-2">
          {TIPOS.map(({ value, label, desc, icon: Icon }) => (
            <label
              key={value}
              className={cn(
                "flex flex-col gap-1 rounded-lg border p-3 cursor-pointer transition-colors min-h-touch",
                "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-rose-700",
                tipo === value ? "border-peri-600 bg-peri-50" : "border-line-strong bg-white hover:bg-cream-50"
              )}
            >
              <input
                type="radio"
                name="tipo"
                value={value}
                checked={tipo === value}
                onChange={() => setTipo(value)}
                className="sr-only"
              />
              <span className="flex items-center gap-1.5 font-medium">
                <Icon className="w-4 h-4" aria-hidden /> {label}
              </span>
              <span className="text-xs text-ink-muted">{desc}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Field
        name="nombre"
        label="Nombre"
        placeholder={esVitrina ? "Vitrina Dominga" : "Pop-Up #7 — Verano"}
        required
        error={state.fieldErrors?.nombre}
      />
      <div className={cn("grid gap-3", esVitrina ? "grid-cols-1" : "grid-cols-2")}>
        <Field
          name="fecha_inicio"
          label={esVitrina ? "Abre desde" : "Inicio"}
          type="date"
          required
          error={state.fieldErrors?.fecha_inicio}
        />
        {!esVitrina && (
          <Field
            name="fecha_fin"
            label="Fin"
            type="date"
            required
            error={state.fieldErrors?.fecha_fin}
          />
        )}
      </div>
      <Field
        name="lugar"
        label="Lugar"
        placeholder="La Central, Plaza Navona"
        error={state.fieldErrors?.lugar}
      />
      <div>
        <label className="label" htmlFor="descripcion">Descripción</label>
        <textarea
          id="descripcion"
          name="descripcion"
          rows={3}
          className="input h-auto py-2 mt-1"
          placeholder="Notas internas (horario, contexto…)"
        />
      </div>

      {state.error && (
        <p className="alert-error" role="alert">
          {state.error}
        </p>
      )}

      <SubmitBtn label={esVitrina ? "Crear vitrina" : "Crear evento"} />
    </form>
  );
}

function Field({
  name, label, type = "text", required, placeholder, error,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  error?: string;
}) {
  const errorId = `${name}-error`;
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="input mt-1"
      />
      {error && <p id={errorId} className="text-xs text-rose-700 mt-1">{error}</p>}
    </div>
  );
}

function SubmitBtn({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn-primary w-full" disabled={pending}>
      {pending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />}
      {label}
    </button>
  );
}
