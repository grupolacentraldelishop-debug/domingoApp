// Motor de promociones. Corre igual en el celular (para mostrar el total) y en
// el servidor (para validar antes de guardar). Todo se calcula en centavos
// para que ambos lleguen exactamente al mismo número.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/supabase/types";
import { diaLocal } from "@/lib/caja";

export type TipoPromo = "segundo_descuento" | "nxm" | "porcentaje" | "precio_cantidad";

export const TIPOS_PROMO: { value: TipoPromo; label: string; ejemplo: string }[] = [
  { value: "segundo_descuento", label: "Segunda unidad con descuento", ejemplo: "2do a mitad de precio" },
  { value: "nxm", label: "Lleva más, paga menos", ejemplo: "2x1, 3x2" },
  { value: "porcentaje", label: "Descuento en %", ejemplo: "20% de descuento" },
  { value: "precio_cantidad", label: "Precio por cantidad", ejemplo: "3 por $20" },
];

export const DIAS_SEMANA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;

export interface Promo {
  id: string;
  expositorId: string;
  nombre: string;
  tipo: TipoPromo;
  porcentaje: number | null;
  lleva: number | null;
  paga: number | null;
  precio: number | null;
  todosLosProductos: boolean;
  combinable: boolean;
  activa: boolean;
  fechaInicio: string | null;
  fechaFin: string | null;
  diasSemana: number[] | null;
  productoIds: string[];
}

export interface LineaVenta {
  productoId: string;
  expositorId: string;
  pvp: number;
  cantidad: number;
}

export interface LineaConDescuento extends LineaVenta {
  /** Precio normal × cantidad */
  lista: number;
  descuento: number;
  /** Lo que se cobra por la línea */
  total: number;
  promocionId: string | null;
  promocionNombre: string | null;
}

export interface ResultadoPromos {
  lineas: LineaConDescuento[];
  totalLista: number;
  totalDescuento: number;
  total: number;
}

const aCentavos = (n: number) => Math.round(n * 100);
const aDolares = (c: number) => c / 100;

type PromoRow = Tables<"promociones"> & { promocion_productos: { producto_id: string }[] | null };

export const PROMO_SELECT = "*, promocion_productos(producto_id)";

export function mapPromo(row: PromoRow): Promo {
  return {
    id: row.id,
    expositorId: row.expositor_id,
    nombre: row.nombre,
    tipo: row.tipo as TipoPromo,
    porcentaje: row.porcentaje,
    lleva: row.lleva,
    paga: row.paga,
    precio: row.precio,
    todosLosProductos: row.todos_los_productos,
    combinable: row.combinable,
    activa: row.activa,
    fechaInicio: row.fecha_inicio,
    fechaFin: row.fecha_fin,
    diasSemana: row.dias_semana,
    productoIds: (row.promocion_productos ?? []).map((pp) => pp.producto_id),
  };
}

export async function cargarPromos(
  supabase: SupabaseClient<Database>,
  expositorIds: string[]
): Promise<Promo[]> {
  if (expositorIds.length === 0) return [];
  const { data } = await supabase
    .from("promociones")
    .select(PROMO_SELECT)
    .in("expositor_id", expositorIds)
    .order("created_at");
  return ((data ?? []) as unknown as PromoRow[]).map(mapPromo);
}

/** Día de la semana (0 = domingo) de una fecha AAAA-MM-DD */
function diaSemana(dia: string): number {
  return new Date(`${dia}T12:00:00Z`).getUTCDay();
}

/** Activa y dentro de sus fechas y días, en hora de Ecuador */
export function promoVigente(p: Promo, fecha: Date = new Date()): boolean {
  if (!p.activa) return false;
  const dia = diaLocal(fecha);
  if (p.fechaInicio && dia < p.fechaInicio) return false;
  if (p.fechaFin && dia > p.fechaFin) return false;
  if (p.diasSemana && p.diasSemana.length > 0 && !p.diasSemana.includes(diaSemana(dia))) return false;
  return true;
}

export function aplicaAProducto(p: Promo, productoId: string, expositorId: string): boolean {
  if (p.expositorId !== expositorId) return false;
  return p.todosLosProductos || p.productoIds.includes(productoId);
}

/** Promos vigentes hoy para un producto (para etiquetas y avisos) */
export function promosDeProducto(
  promos: Promo[],
  productoId: string,
  expositorId: string,
  fecha: Date = new Date()
): Promo[] {
  return promos.filter((p) => promoVigente(p, fecha) && aplicaAProducto(p, productoId, expositorId));
}

interface Unidad {
  idx: number;
  linea: number;
  productoId: string;
  centavos: number;
}

/** Descuento por unidad (en centavos) que da una promo sobre un grupo, ya ordenado de mayor a menor precio */
function descuentosDeGrupo(p: Promo, grupo: Unidad[]): Map<number, number> {
  const res = new Map<number, number>();
  const pct = p.porcentaje ?? 0;

  if (p.tipo === "porcentaje") {
    for (const u of grupo) res.set(u.idx, Math.round((u.centavos * pct) / 100));
    return res;
  }

  if (p.tipo === "segundo_descuento") {
    for (let i = 1; i < grupo.length; i += 2) {
      const u = grupo[i]!;
      res.set(grupo[i - 1]!.idx, 0);
      res.set(u.idx, Math.round((u.centavos * pct) / 100));
    }
    return res;
  }

  const n = p.lleva ?? 0;
  if (n < 2) return res;

  for (let i = 0; i + n <= grupo.length; i += n) {
    const bloque = grupo.slice(i, i + n);
    if (p.tipo === "nxm") {
      const gratis = n - (p.paga ?? n);
      bloque.forEach((u, j) => res.set(u.idx, j >= n - gratis ? u.centavos : 0));
    } else {
      // precio_cantidad: el bloque cuesta el precio fijo; la diferencia se
      // reparte entre las unidades según su precio
      const suma = bloque.reduce((a, u) => a + u.centavos, 0);
      const ahorro = suma - aCentavos(p.precio ?? 0);
      if (ahorro <= 0) continue;
      let repartido = 0;
      bloque.forEach((u, j) => {
        const parte = j === bloque.length - 1 ? ahorro - repartido : Math.floor((ahorro * u.centavos) / suma);
        repartido += parte;
        res.set(u.idx, parte);
      });
    }
  }
  return res;
}

function evaluar(p: Promo, unidades: Unidad[]): Map<number, number> {
  const grupos = new Map<string, Unidad[]>();
  for (const u of unidades) {
    const clave = p.combinable ? "*" : u.productoId;
    grupos.set(clave, [...(grupos.get(clave) ?? []), u]);
  }
  const res = new Map<number, number>();
  for (const grupo of Array.from(grupos.values())) {
    grupo.sort((a, b) => b.centavos - a.centavos || a.idx - b.idx);
    descuentosDeGrupo(p, grupo).forEach((v, k) => res.set(k, v));
  }
  return res;
}

const sumar = (m: Map<number, number>) => Array.from(m.values()).reduce((a, b) => a + b, 0);

/**
 * Aplica las promos vigentes a la boleta. Cada unidad recibe como mucho una
 * promo; se elige primero la que más descuenta y así sucesivamente.
 */
export function aplicarPromociones(
  lineas: LineaVenta[],
  promos: Promo[],
  fecha: Date = new Date()
): ResultadoPromos {
  const unidades: Unidad[] = [];
  lineas.forEach((l, linea) => {
    for (let k = 0; k < l.cantidad; k++) {
      unidades.push({ idx: unidades.length, linea, productoId: l.productoId, centavos: aCentavos(l.pvp) });
    }
  });

  const descuentoUnidad = new Map<number, { centavos: number; promo: Promo }>();
  const usadas = new Set<number>();
  let pendientes = promos.filter((p) => promoVigente(p, fecha));

  for (;;) {
    let mejor: { promo: Promo; res: Map<number, number>; total: number } | null = null;
    for (const p of pendientes) {
      const aplicables = unidades.filter(
        (u) => !usadas.has(u.idx) && aplicaAProducto(p, u.productoId, lineas[u.linea]!.expositorId)
      );
      const res = evaluar(p, aplicables);
      const total = sumar(res);
      if (total > 0 && (!mejor || total > mejor.total)) mejor = { promo: p, res, total };
    }
    if (!mejor) break;
    const elegida = mejor;
    elegida.res.forEach((centavos, idx) => {
      usadas.add(idx);
      if (centavos > 0) descuentoUnidad.set(idx, { centavos, promo: elegida.promo });
    });
    pendientes = pendientes.filter((p) => p.id !== elegida.promo.id);
  }

  const resultado = lineas.map((l, i): LineaConDescuento => {
    const porPromo = new Map<string, { centavos: number; promo: Promo }>();
    let desc = 0;
    unidades
      .filter((u) => u.linea === i)
      .forEach((u) => {
        const d = descuentoUnidad.get(u.idx);
        if (!d) return;
        desc += d.centavos;
        const prev = porPromo.get(d.promo.id);
        porPromo.set(d.promo.id, { centavos: (prev?.centavos ?? 0) + d.centavos, promo: d.promo });
      });
    const principal = Array.from(porPromo.values()).sort((a, b) => b.centavos - a.centavos)[0];
    const lista = aCentavos(l.pvp) * l.cantidad;
    return {
      ...l,
      lista: aDolares(lista),
      descuento: aDolares(desc),
      total: aDolares(lista - desc),
      promocionId: principal?.promo.id ?? null,
      promocionNombre: principal?.promo.nombre ?? null,
    };
  });

  const totalLista = resultado.reduce((a, l) => a + aCentavos(l.lista), 0);
  const totalDescuento = resultado.reduce((a, l) => a + aCentavos(l.descuento), 0);
  return {
    lineas: resultado,
    totalLista: aDolares(totalLista),
    totalDescuento: aDolares(totalDescuento),
    total: aDolares(totalLista - totalDescuento),
  };
}

function formatoPrecio(n: number) {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}

function formatoPct(n: number) {
  return `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
}

type PromoDescribible = Pick<Promo, "tipo" | "porcentaje" | "lleva" | "paga" | "precio">;

/** Texto corto de la mecánica: "2x1", "2do a mitad de precio", "3 por $20" */
export function describirPromo(p: PromoDescribible): string {
  switch (p.tipo) {
    case "segundo_descuento":
      if (p.porcentaje === 100) return "2do gratis";
      if (p.porcentaje === 50) return "2do a mitad de precio";
      return `2do con ${formatoPct(p.porcentaje ?? 0)} de descuento`;
    case "nxm":
      return `${p.lleva ?? "?"}x${p.paga ?? "?"}`;
    case "porcentaje":
      return `${formatoPct(p.porcentaje ?? 0)} de descuento`;
    case "precio_cantidad":
      return `${p.lleva ?? "?"} por ${formatoPrecio(p.precio ?? 0)}`;
  }
}

function fechaCorta(dia: string) {
  return new Intl.DateTimeFormat("es-EC", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${dia}T12:00:00Z`)
  );
}

/** "Del 5 dic al 20 dic · Sáb y Dom" o null si aplica siempre */
export function describirVigencia(p: Pick<Promo, "fechaInicio" | "fechaFin" | "diasSemana">): string | null {
  const partes: string[] = [];
  if (p.fechaInicio && p.fechaFin) partes.push(`Del ${fechaCorta(p.fechaInicio)} al ${fechaCorta(p.fechaFin)}`);
  else if (p.fechaInicio) partes.push(`Desde el ${fechaCorta(p.fechaInicio)}`);
  else if (p.fechaFin) partes.push(`Hasta el ${fechaCorta(p.fechaFin)}`);
  if (p.diasSemana && p.diasSemana.length > 0 && p.diasSemana.length < 7) {
    // De lunes a domingo, como se lee en Ecuador
    const dias = [...p.diasSemana].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DIAS_SEMANA[d] ?? "");
    partes.push(dias.length === 1 ? `Solo ${dias[0]}` : `${dias.slice(0, -1).join(", ")} y ${dias[dias.length - 1]}`);
  }
  return partes.length ? partes.join(" · ") : null;
}

/** Estado de la promo para mostrar en la lista de administración */
export function estadoPromo(p: Promo, fecha: Date = new Date()): "activa" | "pausada" | "programada" | "vencida" | "fuera_de_dia" {
  if (!p.activa) return "pausada";
  const dia = diaLocal(fecha);
  if (p.fechaFin && dia > p.fechaFin) return "vencida";
  if (p.fechaInicio && dia < p.fechaInicio) return "programada";
  if (!promoVigente(p, fecha)) return "fuera_de_dia";
  return "activa";
}
