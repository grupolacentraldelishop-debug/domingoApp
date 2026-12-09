"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { GastoForm } from "./GastoForm";
import type { Opcion } from "./tipos";

/** Botón "Registrar gasto" que abre el formulario en su lugar */
export function RegistrarGasto(props: {
  categorias: Opcion[];
  hoy: string;
  eventoFijo?: Opcion;
  eventos?: Opcion[];
  productos?: Opcion[];
  className?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  if (abierto) return <GastoForm {...props} onClose={() => setAbierto(false)} />;
  return (
    <button className={props.className ?? "btn-primary w-full sm:w-auto"} onClick={() => setAbierto(true)}>
      <Plus size={16} aria-hidden />
      Registrar gasto
    </button>
  );
}
