"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { ChevronDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

type EventoOpt = { id: string; nombre: string; tipo: string };

export function EventoSelector({
  eventos,
  activeId,
  puedeCrear,
}: {
  eventos: EventoOpt[];
  activeId: string;
  puedeCrear: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = eventos.find((e) => e.id === activeId);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        className="inline-flex items-center gap-1.5 min-h-touch px-3 rounded border border-line-strong bg-white text-sm hover:bg-cream-100 max-w-full sm:max-w-xs"
      >
        <span className="truncate">{active?.nombre ?? "Selecciona un espacio"}</span>
        <ChevronDown className="w-4 h-4 shrink-0 text-ink-subtle" aria-hidden />
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1 w-72 max-w-[calc(100vw-2rem)] max-h-80 overflow-auto bg-white rounded-lg border-hairline shadow-lg py-1 z-40">
          {eventos.map((e) => (
            <Link
              key={e.id}
              href={`/eventos/${e.id}`}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center min-h-touch px-3 text-sm hover:bg-cream-100",
                e.id === activeId && "bg-cream-100 font-medium"
              )}
            >
              <span className="flex-1 min-w-0 truncate">{e.nombre}</span>
              {e.tipo === "vitrina" && (
                <span className="ml-2 text-xs text-rose-700 font-medium shrink-0">Vitrina</span>
              )}
            </Link>
          ))}
          <div className="border-t border-line mt-1 pt-1">
            {puedeCrear && (
              <Link
                href="/eventos/nuevo"
                onClick={() => setOpen(false)}
                className="flex items-center gap-1.5 min-h-touch px-3 text-sm text-rose-700 hover:bg-cream-100"
              >
                <Plus className="w-3.5 h-3.5" />
                Nuevo espacio
              </Link>
            )}
            <Link
              href="/eventos"
              onClick={() => setOpen(false)}
              className="flex items-center min-h-touch px-3 text-sm text-ink-muted hover:bg-cream-100"
            >
              Ver todos
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
