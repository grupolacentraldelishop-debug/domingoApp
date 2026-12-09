"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, Plus, X } from "lucide-react";
import { actualizarCategoria, crearCategoria } from "@/app/actions/gastos";
import { cn } from "@/lib/utils";

export function Categorias({ categorias }: { categorias: { id: string; nombre: string; activa: boolean }[] }) {
  const router = useRouter();
  const [nueva, setNueva] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function correr(accion: () => Promise<{ error?: string } | { success: boolean }>) {
    setError(null);
    setOcupado(true);
    const res = await accion();
    setOcupado(false);
    if ("error" in res && res.error) {
      setError(res.error);
      return false;
    }
    router.refresh();
    return true;
  }

  return (
    <details className="card">
      <summary className="cursor-pointer min-h-touch flex items-center font-semibold">Categorías ({categorias.filter((c) => c.activa).length})</summary>
      <div className="mt-3 space-y-3">
        <ul className="divide-y divide-line border-y border-line text-sm">
          {categorias.map((c) => (
            <li key={c.id} className="flex items-center gap-2 min-h-touch">
              {editando === c.id ? (
                <>
                  <input
                    aria-label="Nombre de la categoría"
                    className="input flex-1"
                    value={texto}
                    maxLength={60}
                    onChange={(e) => setTexto(e.target.value)}
                    autoFocus
                  />
                  <button
                    className="btn-icon"
                    aria-label="Guardar nombre"
                    disabled={ocupado}
                    onClick={async () => {
                      if (await correr(() => actualizarCategoria(c.id, { nombre: texto }))) setEditando(null);
                    }}
                  >
                    <Check size={16} />
                  </button>
                  <button className="btn-icon" aria-label="Cancelar" onClick={() => setEditando(null)}>
                    <X size={16} />
                  </button>
                </>
              ) : (
                <>
                  <span className={cn("flex-1 break-words", !c.activa && "text-ink-muted line-through")}>{c.nombre}</span>
                  <button
                    className="btn-icon"
                    aria-label={`Cambiar nombre de ${c.nombre}`}
                    onClick={() => {
                      setEditando(c.id);
                      setTexto(c.nombre);
                    }}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    className="text-xs font-medium text-rose-700 min-h-touch px-2"
                    disabled={ocupado}
                    onClick={() => correr(() => actualizarCategoria(c.id, { activa: !c.activa }))}
                  >
                    {c.activa ? "Ocultar" : "Mostrar"}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await correr(() => crearCategoria(nueva))) setNueva("");
          }}
        >
          <input
            aria-label="Nueva categoría"
            className="input flex-1"
            value={nueva}
            maxLength={60}
            onChange={(e) => setNueva(e.target.value)}
            placeholder="Nueva categoría"
          />
          <button type="submit" className="btn-secondary" disabled={ocupado || !nueva.trim()}>
            <Plus size={16} aria-hidden />
            Agregar
          </button>
        </form>
        <p className="text-xs text-ink-muted">Las categorías ocultas no aparecen al registrar gastos, pero se conservan en los gastos anteriores.</p>
        {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
      </div>
    </details>
  );
}
