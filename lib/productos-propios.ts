// Productos propios de Dominga: no llevan comisión; la ganancia es lo cobrado menos el costo.

import { formatMoney } from "@/lib/utils";

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface Margen {
  monto: number;
  /** Porcentaje sobre el precio de venta */
  porcentaje: number;
}

export function margenPropio(pvp: number, costo: number | null | undefined): Margen | null {
  if (costo == null || !(pvp > 0)) return null;
  const monto = r2(pvp - costo);
  return { monto, porcentaje: Math.round((monto / pvp) * 1000) / 10 };
}

export interface VentaPropia {
  producto_id: string;
  descripcion: string;
  cantidad: number;
  /** Lo cobrado por la línea */
  pvp: number;
  /** Costo guardado al momento de la venta; null si el producto no tenía costo */
  costo_unitario: number | null;
}

export interface GananciaProducto {
  productoId: string;
  descripcion: string;
  unidades: number;
  ingreso: number;
  costo: number;
  ganancia: number;
  /** Unidades vendidas sin costo registrado: no entran en costo ni ganancia */
  unidadesSinCosto: number;
  ingresoSinCosto: number;
}

export interface ResumenPropios {
  productos: GananciaProducto[];
  unidades: number;
  ingreso: number;
  costo: number;
  ganancia: number;
  unidadesSinCosto: number;
  ingresoSinCosto: number;
}

export function gananciaPropios(ventas: VentaPropia[]): ResumenPropios {
  const porProducto = new Map<string, GananciaProducto>();
  for (const v of ventas) {
    const g = porProducto.get(v.producto_id) ?? {
      productoId: v.producto_id,
      descripcion: v.descripcion,
      unidades: 0,
      ingreso: 0,
      costo: 0,
      ganancia: 0,
      unidadesSinCosto: 0,
      ingresoSinCosto: 0,
    };
    g.unidades += v.cantidad;
    g.ingreso = r2(g.ingreso + v.pvp);
    if (v.costo_unitario == null) {
      g.unidadesSinCosto += v.cantidad;
      g.ingresoSinCosto = r2(g.ingresoSinCosto + v.pvp);
    } else {
      const costo = r2(v.costo_unitario * v.cantidad);
      g.costo = r2(g.costo + costo);
      g.ganancia = r2(g.ganancia + v.pvp - costo);
    }
    porProducto.set(v.producto_id, g);
  }
  const productos = Array.from(porProducto.values()).sort(
    (a, b) => b.ingreso - a.ingreso || a.descripcion.localeCompare(b.descripcion, "es")
  );
  const suma = (f: (g: GananciaProducto) => number) => r2(productos.reduce((s, g) => s + f(g), 0));
  return {
    productos,
    unidades: productos.reduce((s, g) => s + g.unidades, 0),
    ingreso: suma((g) => g.ingreso),
    costo: suma((g) => g.costo),
    ganancia: suma((g) => g.ganancia),
    unidadesSinCosto: productos.reduce((s, g) => s + g.unidadesSinCosto, 0),
    ingresoSinCosto: suma((g) => g.ingresoSinCosto),
  };
}

/** "$5,00 (62,5 %)" */
export function textoMargen(m: Margen): string {
  const pct = m.porcentaje.toLocaleString("es-EC", { maximumFractionDigits: 1 });
  return `${formatMoney(m.monto)} (${pct} %)`;
}
