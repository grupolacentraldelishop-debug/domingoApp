"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Tag, Package, ShoppingBag, BarChart3 } from "lucide-react";

const ITEMS = [
  { href: "expositores", label: "Marcas", icon: Tag },
  { href: "inventario", label: "Inventario", icon: Package },
  { href: "ventas", label: "Ventas", icon: ShoppingBag },
  { href: "reportes", label: "Reportes", icon: BarChart3 },
] as const;

export function EventoNav({ eventoId }: { eventoId: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Secciones del evento" className="border-b border-line bg-cream-50 sticky top-14 z-20">
      <div className="max-w-5xl mx-auto grid grid-cols-4">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const path = `/eventos/${eventoId}/${href}`;
          const active = pathname.startsWith(path);
          return (
            <Link
              key={href}
              href={path}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 min-h-touch px-1 py-2 text-xs sm:text-sm border-b-2 transition-colors",
                active
                  ? "border-rose-700 text-rose-700 font-semibold"
                  : "border-transparent text-ink-muted hover:text-ink"
              )}
            >
              <Icon className="w-5 h-5 sm:w-4 sm:h-4" aria-hidden />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
