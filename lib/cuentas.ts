import type { Cuenta } from "./gastos";

/** A qué cuenta llega lo cobrado con cada método de pago */
export const CUENTA_DE_METODO: Record<string, Cuenta> = {
  efectivo: "efectivo",
  transferencia: "banco",
  tarjeta: "banco",
};

const c = (n: number) => Math.round(n * 100);
const d = (n: number) => n / 100;

export interface SaldoInicial {
  fecha: string;
  monto: number;
}

export interface MovimientosInput {
  inicio: Record<Cuenta, SaldoInicial>;
  /** Boletas activas: día (AAAA-MM-DD en Ecuador), método, total cobrado y si la transferencia está verificada */
  ventas: { dia: string; metodo: string; total: number; verificada: boolean }[];
  /** Pagos a marcas no anulados */
  pagosMarca: { fecha: string; metodo: string; monto: number }[];
  pagosGasto: { fecha: string; cuenta: string | null; monto: number }[];
}

export interface CuentaCalculada {
  cuenta: Cuenta;
  desde: string;
  inicial: number;
  ventas: number;
  pagosMarcas: number;
  gastos: number;
  saldo: number;
}

export interface Movimientos {
  cuentas: CuentaCalculada[];
  total: number;
  /** Transferencias de clientes desde la fecha de inicio que todavía no se verificaron (no entran al banco) */
  porVerificar: number;
}

/**
 * Cuánto debería haber en cada cuenta: saldo inicial + ventas cobradas − pagos a
 * marcas − gastos pagados, contando desde la fecha de inicio de esa cuenta.
 */
export function calcularMovimientos(input: MovimientosInput): Movimientos {
  let porVerificar = 0;
  const cuentas = (["banco", "efectivo"] as const).map((cuenta) => {
    const { fecha, monto } = input.inicio[cuenta];
    let ventas = 0;
    for (const v of input.ventas) {
      if (v.dia < fecha || CUENTA_DE_METODO[v.metodo] !== cuenta) continue;
      if (v.metodo === "transferencia" && !v.verificada) {
        porVerificar += c(v.total);
        continue;
      }
      ventas += c(v.total);
    }
    const pagosMarcas = input.pagosMarca
      .filter((p) => p.fecha >= fecha && (p.metodo === "efectivo" ? "efectivo" : "banco") === cuenta)
      .reduce((s, p) => s + c(p.monto), 0);
    const gastos = input.pagosGasto
      .filter((p) => p.fecha >= fecha && p.cuenta === cuenta)
      .reduce((s, p) => s + c(p.monto), 0);
    return {
      cuenta,
      desde: fecha,
      inicial: monto,
      ventas: d(ventas),
      pagosMarcas: d(pagosMarcas),
      gastos: d(gastos),
      saldo: d(c(monto) + ventas - pagosMarcas - gastos),
    };
  });
  return { cuentas, total: d(cuentas.reduce((s, x) => s + c(x.saldo), 0)), porVerificar: d(porVerificar) };
}

export interface DeudaMarca {
  marcaId: string;
  marca: string;
  /** Liquidaciones hechas que faltan pagar (incluye las acumuladas al siguiente corte) */
  liquidado: number;
  /** Lo que le toca por ventas que todavía no entran en un corte (antes de descontar fee o stand) */
  sinCorte: number;
  total: number;
}

export function deudaPorMarca(
  liquidaciones: { marcaId: string; marca: string; saldo: number }[],
  sinCorte: { marcaId: string; marca: string; monto: number }[]
): { aMarcas: DeudaMarca[]; marcasNosDeben: { marcaId: string; marca: string; monto: number }[] } {
  const mapa = new Map<string, { marca: string; liquidado: number; sinCorte: number }>();
  const fila = (id: string, marca: string) => {
    const f = mapa.get(id) ?? { marca, liquidado: 0, sinCorte: 0 };
    mapa.set(id, f);
    return f;
  };
  for (const l of liquidaciones) fila(l.marcaId, l.marca).liquidado += c(l.saldo);
  for (const v of sinCorte) fila(v.marcaId, v.marca).sinCorte += c(v.monto);

  const aMarcas: DeudaMarca[] = [];
  const marcasNosDeben: { marcaId: string; marca: string; monto: number }[] = [];
  for (const [marcaId, f] of Array.from(mapa.entries())) {
    const total = f.liquidado + f.sinCorte;
    if (total > 0) {
      aMarcas.push({ marcaId, marca: f.marca, liquidado: d(f.liquidado), sinCorte: d(f.sinCorte), total: d(total) });
    } else if (total < 0) {
      marcasNosDeben.push({ marcaId, marca: f.marca, monto: d(-total) });
    }
  }
  aMarcas.sort((a, b) => b.total - a.total);
  marcasNosDeben.sort((a, b) => b.monto - a.monto);
  return { aMarcas, marcasNosDeben };
}

/** Lo cobrado por método en un período, para cuadrar con el banco */
export function cobradoPorMetodo(ventas: { metodo: string; total: number; verificada: boolean }[]) {
  const mapa = new Map<string, { total: number; sinVerificar: number; boletas: number }>();
  for (const v of ventas) {
    const f = mapa.get(v.metodo) ?? { total: 0, sinVerificar: 0, boletas: 0 };
    f.total += c(v.total);
    f.boletas += 1;
    if (v.metodo === "transferencia" && !v.verificada) f.sinVerificar += c(v.total);
    mapa.set(v.metodo, f);
  }
  return Array.from(mapa.entries())
    .map(([metodo, f]) => ({ metodo, total: d(f.total), sinVerificar: d(f.sinVerificar), boletas: f.boletas }))
    .sort((a, b) => b.total - a.total);
}
