import { BadgePercent } from "lucide-react";
import { cn } from "@/lib/utils";

export function PromoTag({ texto, apagada, className }: { texto: string; apagada?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full max-w-full",
        apagada ? "bg-cream-200 text-ink-muted" : "bg-rose-100 text-rose-800",
        className
      )}
    >
      <BadgePercent className="w-3.5 h-3.5 shrink-0" aria-hidden />
      <span className="truncate">{texto}</span>
    </span>
  );
}
