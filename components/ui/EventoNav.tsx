"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Tag, Package, ShoppingBag, Wallet, BarChart3 } from "lucide-react";

// Subpáginas que cuelgan de otra sección (Promociones desde Marcas, Cortes desde Reportes)
const TAMBIEN: Record<string, string[]> = { expositores: ["promociones"], reportes: ["cortes"] };

const ITEMS = [
  { href: "expositores", label: "Marcas", icon: Tag, soloAdmin: true },
  { href: "inventario", label: "Inventario", icon: Package, soloAdmin: true },
  { href: "ventas", label: "Ventas", icon: ShoppingBag, soloAdmin: false },
  { href: "caja", label: "Caja", icon: Wallet, soloAdmin: false },
  { href: "reportes", label: "Reportes", icon: BarChart3, soloAdmin: false },
] as const;

const COLS: Record<number, string> = { 3: "grid-cols-3", 4: "grid-cols-4", 5: "grid-cols-5" };

export function EventoNav({ eventoId, esAdmin }: { eventoId: string; esAdmin: boolean }) {
  const pathname = usePathname();
  const items = ITEMS.filter((i) => esAdmin || !i.soloAdmin);
  return (
    <nav aria-label="Secciones del evento" className="border-b border-line bg-cream-200 sticky top-14 z-20">
      <div className={cn("max-w-5xl mx-auto grid", COLS[items.length] ?? "grid-cols-3")}>
        {items.map(({ href, label, icon: Icon }) => {
          const path = `/eventos/${eventoId}/${href}`;
          const active =
            pathname.startsWith(path) ||
            (TAMBIEN[href] ?? []).some((h) => pathname.startsWith(`/eventos/${eventoId}/${h}`));
          return (
            <Link
              key={href}
              href={path}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 min-h-touch px-1 py-2 text-xs sm:text-sm border-b-2 transition-colors focus-visible:outline-none focus-visible:bg-peri-100",
                active
                  ? "border-peri-600 text-peri-800 font-semibold"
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
