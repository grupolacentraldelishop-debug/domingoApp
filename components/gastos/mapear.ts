import type { GastoVista } from "./tipos";

export const GASTO_SELECT =
  "id, concepto, monto, monto_pagado, fecha, evento_id, producto_id, gasto_fijo_id, cuota_numero, archivo, nota, categorias_gasto(nombre), eventos(nombre), productos(descripcion), gastos_fijos(cuotas_total), gasto_pagos(id, fecha, monto, cuenta)";

export interface GastoRaw {
  id: string;
  concepto: string;
  monto: number;
  monto_pagado: number;
  fecha: string;
  evento_id: string | null;
  producto_id: string | null;
  gasto_fijo_id: string | null;
  cuota_numero: number | null;
  archivo: string | null;
  nota: string | null;
  categorias_gasto: { nombre: string } | null;
  eventos: { nombre: string } | null;
  productos: { descripcion: string } | null;
  gastos_fijos: { cuotas_total: number | null } | null;
  gasto_pagos: { id: string; fecha: string; monto: number; cuenta: string | null }[];
}

export function aVista(g: GastoRaw): GastoVista {
  return {
    id: g.id,
    concepto: g.concepto,
    monto: g.monto,
    montoPagado: g.monto_pagado,
    fecha: g.fecha,
    categoria: g.categorias_gasto?.nombre ?? null,
    ambito: g.eventos?.nombre ?? (g.productos ? `Producto: ${g.productos.descripcion}` : "General"),
    eventoId: g.evento_id,
    esFijo: !!g.gasto_fijo_id,
    cuota:
      g.cuota_numero && g.gastos_fijos?.cuotas_total ? { numero: g.cuota_numero, total: g.gastos_fijos.cuotas_total } : null,
    archivo: g.archivo,
    nota: g.nota,
    pagos: [...(g.gasto_pagos ?? [])].sort((a, b) => (a.fecha < b.fecha ? -1 : 1)),
  };
}
