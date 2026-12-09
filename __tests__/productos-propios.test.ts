import { describe, expect, test } from "bun:test";
import { gananciaPropios, margenPropio, textoMargen } from "@/lib/productos-propios";

describe("margenPropio", () => {
  test("monto y porcentaje sobre el precio", () => {
    expect(margenPropio(12, 4.5)).toEqual({ monto: 7.5, porcentaje: 62.5 });
    expect(margenPropio(10, 10)).toEqual({ monto: 0, porcentaje: 0 });
    expect(margenPropio(8, 9)).toEqual({ monto: -1, porcentaje: -12.5 });
  });

  test("sin costo o sin precio no hay margen", () => {
    expect(margenPropio(12, null)).toBeNull();
    expect(margenPropio(0, 3)).toBeNull();
  });
});

describe("gananciaPropios", () => {
  test("agrupa por producto y usa el costo guardado en cada venta", () => {
    const r = gananciaPropios([
      { producto_id: "a", descripcion: "Llavero", cantidad: 2, pvp: 16, costo_unitario: 3 },
      // Lote nuevo con otro costo y venta con descuento
      { producto_id: "a", descripcion: "Llavero", cantidad: 1, pvp: 6, costo_unitario: 3.5 },
      { producto_id: "b", descripcion: "Pañuelo", cantidad: 1, pvp: 25, costo_unitario: 9.99 },
    ]);
    expect(r.productos.map((p) => [p.descripcion, p.unidades, p.ingreso, p.costo, p.ganancia])).toEqual([
      ["Pañuelo", 1, 25, 9.99, 15.01],
      ["Llavero", 3, 22, 9.5, 12.5],
    ]);
    expect([r.unidades, r.ingreso, r.costo, r.ganancia]).toEqual([4, 47, 19.49, 27.51]);
    expect(r.unidadesSinCosto).toBe(0);
  });

  test("las ventas sin costo cuentan como ingreso pero no como ganancia", () => {
    const r = gananciaPropios([
      { producto_id: "a", descripcion: "Llavero", cantidad: 3, pvp: 24, costo_unitario: null },
      { producto_id: "a", descripcion: "Llavero", cantidad: 1, pvp: 8, costo_unitario: 3 },
    ]);
    expect(r.productos[0]).toMatchObject({
      unidades: 4,
      ingreso: 32,
      costo: 3,
      ganancia: 5,
      unidadesSinCosto: 3,
      ingresoSinCosto: 24,
    });
  });
});

describe("textoMargen", () => {
  test("usa coma decimal", () => {
    expect(textoMargen({ monto: 5, porcentaje: 62.5 })).toMatch(/5,00 \(62,5 %\)$/);
  });
});
