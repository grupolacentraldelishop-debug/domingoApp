import { formatMoney } from "./utils";

export const METODO_PAGO_MARCA: Record<string, string> = {
  transferencia: "Transferencia",
  efectivo: "Efectivo",
};

export interface LiquidacionPorPagar {
  id: string;
  periodo: string;
  /** Fin del período (AAAA-MM-DD), para pagar primero lo más antiguo */
  periodoFin: string;
  /** Lo que falta pagar */
  saldo: number;
}

const centavos = (n: number) => Math.round(n * 100);

/**
 * Reparte un pago entre las liquidaciones pendientes, de la más antigua a la más
 * nueva. Si `primero` viene, esa se cubre antes que las demás.
 */
export function proponerReparto(
  monto: number,
  pendientes: LiquidacionPorPagar[],
  primero?: string
): Record<string, number> {
  const orden = [...pendientes].sort((a, b) => {
    if (a.id === primero) return -1;
    if (b.id === primero) return 1;
    return a.periodoFin.localeCompare(b.periodoFin);
  });
  let resto = Math.max(0, centavos(monto));
  const reparto: Record<string, number> = {};
  for (const l of orden) {
    const toca = Math.min(resto, Math.max(0, centavos(l.saldo)));
    reparto[l.id] = toca / 100;
    resto -= toca;
  }
  return reparto;
}

export function sumaReparto(reparto: Record<string, number>): number {
  return Object.values(reparto).reduce((s, n) => s + centavos(n), 0) / 100;
}

/** "Vitrina · noviembre 2026: $100,00 · Pop-up · 1 – 3 dic: $30,00 · Total: $130,00" */
export function textoDesglose(lineas: { periodo: string; monto: number }[]): string {
  const total = lineas.reduce((s, l) => s + centavos(l.monto), 0) / 100;
  const partes = lineas.map((l) => `${l.periodo}: ${formatMoney(l.monto)}`);
  return lineas.length > 1 ? [...partes, `Total: ${formatMoney(total)}`].join(" · ") : partes.join("");
}

/** Mensaje para avisarle a la marca del pago */
export function textoPagoWhatsApp(
  marca: string,
  pago: { monto: number; metodo: string; fecha: string; comprobante: string | null },
  lineas: { periodo: string; monto: number }[]
): string {
  const metodo = pago.metodo === "efectivo" ? "en efectivo" : "por transferencia";
  const comp = pago.comprobante ? ` (comprobante ${pago.comprobante})` : "";
  return `Hola ${marca}, te hice un pago de ${formatMoney(pago.monto)} ${metodo}${comp}. Corresponde a: ${textoDesglose(
    lineas
  )}. ¡Gracias!`;
}
