import { ESTADO_FACTURA, ESTADO_PAGO } from "@/lib/liquidaciones";
import { cn } from "@/lib/utils";

const COLOR_PAGO: Record<string, string> = {
  pendiente: "bg-amber-50 text-amber-900",
  parcial: "bg-amber-50 text-amber-900",
  pagado: "bg-emerald-50 text-emerald-900",
  acumulado: "bg-cream-200 text-ink",
};

export function EstadoChips({ pago, factura }: { pago: string; factura: string }) {
  return (
    <span className="flex flex-wrap gap-1 mt-1">
      <span className={cn("text-[11px] leading-4 font-medium px-1.5 py-0.5 rounded", COLOR_PAGO[pago] ?? "bg-cream-100")}>
        {ESTADO_PAGO[pago] ?? pago}
      </span>
      <span
        className={cn(
          "text-[11px] leading-4 font-medium px-1.5 py-0.5 rounded",
          factura === "recibida" ? "bg-emerald-50 text-emerald-900" : "bg-cream-100 text-ink-muted"
        )}
      >
        {ESTADO_FACTURA[factura] ?? factura}
      </span>
    </span>
  );
}
