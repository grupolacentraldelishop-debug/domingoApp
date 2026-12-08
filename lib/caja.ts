// Cálculos del cierre de caja. El "día" es la fecha en hora de Ecuador, igual
// que en la función cerrar_caja de la base de datos.

export const ZONA = "America/Guayaquil";

export type MetodoPago = "efectivo" | "tarjeta" | "transferencia";
export const METODOS: MetodoPago[] = ["efectivo", "tarjeta", "transferencia"];
export const METODO_LABEL: Record<string, string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  transferencia: "Transferencia",
};

export function diaLocal(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  // en-CA da el formato AAAA-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(d);
}

export function etiquetaDia(dia: string, opciones: { largo?: boolean } = {}): string {
  // Mediodía UTC para que el día no cambie al formatear en Ecuador
  const d = new Date(`${dia}T12:00:00Z`);
  return new Intl.DateTimeFormat("es-EC", {
    weekday: opciones.largo ? "long" : "short",
    day: "numeric",
    month: opciones.largo ? "long" : "short",
    timeZone: ZONA,
  }).format(d);
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface BoletaCaja {
  fecha: string;
  estado: string;
  metodo_pago: string;
  total_pvp: number;
  vendedora: string | null;
}

export interface ResumenDia {
  porMetodo: Record<MetodoPago, { boletas: number; total: number }>;
  total: number;
  boletas: number;
  anuladas: number;
  porVendedora: { nombre: string; boletas: number; total: number }[];
}

export function resumenDia(boletas: BoletaCaja[], dia: string): ResumenDia {
  const porMetodo = {
    efectivo: { boletas: 0, total: 0 },
    tarjeta: { boletas: 0, total: 0 },
    transferencia: { boletas: 0, total: 0 },
  } satisfies ResumenDia["porMetodo"];
  const vendedoras = new Map<string, { boletas: number; total: number }>();
  let anuladas = 0;

  for (const b of boletas) {
    if (diaLocal(b.fecha) !== dia) continue;
    if (b.estado !== "activa") {
      anuladas++;
      continue;
    }
    const m = porMetodo[b.metodo_pago as MetodoPago];
    if (m) {
      m.boletas++;
      m.total = r2(m.total + b.total_pvp);
    }
    const nombre = b.vendedora ?? "Sin nombre";
    const v = vendedoras.get(nombre) ?? { boletas: 0, total: 0 };
    v.boletas++;
    v.total = r2(v.total + b.total_pvp);
    vendedoras.set(nombre, v);
  }

  const total = r2(METODOS.reduce((s, m) => s + porMetodo[m].total, 0));
  const boletasActivas = METODOS.reduce((s, m) => s + porMetodo[m].boletas, 0);

  return {
    porMetodo,
    total,
    boletas: boletasActivas,
    anuladas,
    porVendedora: [...vendedoras.entries()]
      .map(([nombre, v]) => ({ nombre, ...v }))
      .sort((a, b) => b.total - a.total),
  };
}

export function cuadre(fondoInicial: number, ventasEfectivo: number, contado: number) {
  const esperado = r2(fondoInicial + ventasEfectivo);
  const diferencia = r2(contado - esperado);
  return { esperado, diferencia };
}

export function textoDiferencia(diferencia: number): string {
  if (diferencia === 0) return "Cuadra";
  return diferencia > 0 ? "Sobra" : "Falta";
}

export interface VentaCaja {
  expositor_id: string;
  marca: string;
  pvp: number;
  descuento: number;
  margen_marca: number;
  margen_dominga: number;
  fecha: string;
  estado: string;
}

export interface ResumenMarca {
  expositorId: string;
  marca: string;
  vendido: number;
  descuento: number;
  marcaTotal: number;
  dominga: number;
}

/** Lo vendido en el día por marca (lo cobrado, con descuentos ya restados) */
export function resumenMarcasDia(ventas: VentaCaja[], dia: string): ResumenMarca[] {
  const map = new Map<string, ResumenMarca>();
  for (const v of ventas) {
    if (v.estado !== "activa" || diaLocal(v.fecha) !== dia) continue;
    const m = map.get(v.expositor_id) ?? {
      expositorId: v.expositor_id,
      marca: v.marca,
      vendido: 0,
      descuento: 0,
      marcaTotal: 0,
      dominga: 0,
    };
    m.vendido = r2(m.vendido + v.pvp);
    m.descuento = r2(m.descuento + v.descuento);
    m.marcaTotal = r2(m.marcaTotal + v.margen_marca);
    m.dominga = r2(m.dominga + v.margen_dominga);
    map.set(v.expositor_id, m);
  }
  return [...map.values()].sort((a, b) => b.vendido - a.vendido || a.marca.localeCompare(b.marca, "es"));
}
