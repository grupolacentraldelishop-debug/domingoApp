export const CUENTAS: Record<string, string> = { banco: "Banco", efectivo: "Efectivo" };
export type Cuenta = "banco" | "efectivo";

export type EstadoGasto = "pagado" | "parcial" | "pendiente";

const centavos = (n: number) => Math.round(n * 100);

export function estadoGasto(g: { monto: number; monto_pagado: number }): EstadoGasto {
  if (centavos(g.monto_pagado) >= centavos(g.monto)) return "pagado";
  return g.monto_pagado > 0 ? "parcial" : "pendiente";
}

export function faltaGasto(g: { monto: number; monto_pagado: number }): number {
  return Math.max(0, centavos(g.monto) - centavos(g.monto_pagado)) / 100;
}

export const ETIQUETA_ESTADO_GASTO: Record<EstadoGasto, string> = {
  pagado: "Pagado",
  parcial: "Pago parcial",
  pendiente: "Pendiente",
};

/** Avance de un gasto fijo en cuotas (por ejemplo, la cuota de $500) */
export function progresoCuotas(
  fijo: { monto: number; cuotas_total: number },
  generados: { monto: number; monto_pagado: number }[]
) {
  const pagadas = generados.filter((g) => estadoGasto(g) === "pagado").length;
  const pagado = generados.reduce((s, g) => s + centavos(g.monto_pagado), 0) / 100;
  // Lo que falta: lo no pagado de las cuotas ya generadas + las que todavía no se generan
  const pendienteGeneradas = generados.reduce((s, g) => s + centavos(faltaGasto(g)), 0);
  const porGenerar = Math.max(0, fijo.cuotas_total - generados.length) * centavos(fijo.monto);
  return {
    pagadas,
    restantes: fijo.cuotas_total - pagadas,
    total: fijo.cuotas_total,
    pagado,
    falta: (pendienteGeneradas + porGenerar) / 100,
  };
}

/** Mes AAAA-MM de una fecha AAAA-MM-DD */
export const mesDe = (fecha: string) => fecha.slice(0, 7);

export function mesAnterior(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

export function mesSiguiente(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}

export function finDeMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
}
