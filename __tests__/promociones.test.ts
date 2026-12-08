import { describe, expect, test } from "bun:test";
import {
  aplicarPromociones,
  describirPromo,
  describirVigencia,
  estadoPromo,
  promoVigente,
  type Promo,
} from "@/lib/promociones";

// Lunes 7 de diciembre de 2026, 15:00 en Ecuador
const HOY = new Date("2026-12-07T20:00:00Z");

function promo(parcial: Partial<Promo>): Promo {
  return {
    id: "p1",
    expositorId: "m1",
    nombre: "Promo",
    tipo: "porcentaje",
    porcentaje: null,
    lleva: null,
    paga: null,
    precio: null,
    todosLosProductos: true,
    combinable: true,
    activa: true,
    fechaInicio: null,
    fechaFin: null,
    diasSemana: null,
    productoIds: [],
    ...parcial,
  };
}

const linea = (productoId: string, pvp: number, cantidad: number, expositorId = "m1") => ({
  productoId,
  expositorId,
  pvp,
  cantidad,
});

describe("promoVigente", () => {
  test("respeta activa, fechas y días en hora de Ecuador", () => {
    expect(promoVigente(promo({}), HOY)).toBe(true);
    expect(promoVigente(promo({ activa: false }), HOY)).toBe(false);
    expect(promoVigente(promo({ fechaInicio: "2026-12-08" }), HOY)).toBe(false);
    expect(promoVigente(promo({ fechaFin: "2026-12-06" }), HOY)).toBe(false);
    expect(promoVigente(promo({ fechaInicio: "2026-12-07", fechaFin: "2026-12-07" }), HOY)).toBe(true);
    expect(promoVigente(promo({ diasSemana: [1] }), HOY)).toBe(true);
    expect(promoVigente(promo({ diasSemana: [0, 6] }), HOY)).toBe(false);
  });

  test("a las 21:00 de Ecuador sigue siendo el mismo día aunque en UTC ya sea mañana", () => {
    const noche = new Date("2026-12-08T02:00:00Z");
    expect(promoVigente(promo({ fechaFin: "2026-12-07" }), noche)).toBe(true);
    expect(promoVigente(promo({ diasSemana: [1] }), noche)).toBe(true);
  });
});

describe("aplicarPromociones", () => {
  test("sin promos no cambia nada", () => {
    const r = aplicarPromociones([linea("a", 10, 2)], [], HOY);
    expect(r.totalDescuento).toBe(0);
    expect(r.total).toBe(20);
    expect(r.lineas[0]!.promocionId).toBeNull();
  });

  test("porcentaje en todas las unidades", () => {
    const r = aplicarPromociones([linea("a", 12.5, 2)], [promo({ porcentaje: 20 })], HOY);
    expect(r.totalDescuento).toBe(5);
    expect(r.total).toBe(20);
    expect(r.lineas[0]!.promocionNombre).toBe("Promo");
  });

  test("segundo a mitad de precio: una unidad no tiene descuento", () => {
    const p = promo({ tipo: "segundo_descuento", porcentaje: 50 });
    expect(aplicarPromociones([linea("a", 20, 1)], [p], HOY).totalDescuento).toBe(0);
    expect(aplicarPromociones([linea("a", 20, 2)], [p], HOY).totalDescuento).toBe(10);
    expect(aplicarPromociones([linea("a", 20, 3)], [p], HOY).totalDescuento).toBe(10);
    expect(aplicarPromociones([linea("a", 20, 4)], [p], HOY).totalDescuento).toBe(20);
  });

  test("segundo con descuento combinable: el descuento va al más barato del par", () => {
    const p = promo({ tipo: "segundo_descuento", porcentaje: 50 });
    const r = aplicarPromociones([linea("a", 30, 1), linea("b", 10, 1)], [p], HOY);
    expect(r.totalDescuento).toBe(5);
    expect(r.lineas[0]!.descuento).toBe(0);
    expect(r.lineas[1]!.descuento).toBe(5);
  });

  test("no combinable: solo cuenta pares del mismo producto", () => {
    const p = promo({ tipo: "segundo_descuento", porcentaje: 50, combinable: false });
    const r = aplicarPromociones([linea("a", 30, 1), linea("b", 10, 1)], [p], HOY);
    expect(r.totalDescuento).toBe(0);
    const r2 = aplicarPromociones([linea("a", 30, 2), linea("b", 10, 1)], [p], HOY);
    expect(r2.totalDescuento).toBe(15);
  });

  test("2x1 y 3x2 regalan los más baratos de cada grupo", () => {
    const dosPorUno = promo({ tipo: "nxm", lleva: 2, paga: 1 });
    expect(aplicarPromociones([linea("a", 15, 2)], [dosPorUno], HOY).total).toBe(15);
    expect(aplicarPromociones([linea("a", 15, 3)], [dosPorUno], HOY).total).toBe(30);

    const tresPorDos = promo({ tipo: "nxm", lleva: 3, paga: 2 });
    const r = aplicarPromociones([linea("a", 10, 1), linea("b", 8, 1), linea("c", 5, 1)], [tresPorDos], HOY);
    expect(r.totalDescuento).toBe(5);
    expect(r.lineas[2]!.descuento).toBe(5);
  });

  test("precio por cantidad reparte el ahorro según el precio", () => {
    const p = promo({ tipo: "precio_cantidad", lleva: 3, precio: 20 });
    const r = aplicarPromociones([linea("a", 10, 3)], [p], HOY);
    expect(r.total).toBe(20);
    expect(r.totalDescuento).toBe(10);

    const mixto = aplicarPromociones([linea("a", 12, 1), linea("b", 9, 2)], [p], HOY);
    expect(mixto.total).toBe(20);
    expect(mixto.lineas[0]!.descuento + mixto.lineas[1]!.descuento).toBe(10);
    expect(mixto.lineas[0]!.descuento).toBeCloseTo(4, 2);

    // Si el combo sale más caro que el precio normal, no se aplica
    const barato = aplicarPromociones([linea("a", 5, 3)], [p], HOY);
    expect(barato.totalDescuento).toBe(0);
  });

  test("el ahorro repartido no deja centavos sueltos", () => {
    const p = promo({ tipo: "precio_cantidad", lleva: 3, precio: 10 });
    const r = aplicarPromociones([linea("a", 4.99, 1), linea("b", 3.33, 1), linea("c", 7.77, 1)], [p], HOY);
    expect(r.total).toBe(10);
    expect(Math.round((r.totalLista - r.totalDescuento) * 100)).toBe(1000);
  });

  test("solo aplica a los productos elegidos y a su marca", () => {
    const p = promo({ porcentaje: 10, todosLosProductos: false, productoIds: ["a"] });
    const r = aplicarPromociones([linea("a", 10, 1), linea("b", 10, 1), linea("a", 10, 1, "m2")], [p], HOY);
    expect(r.lineas.map((l) => l.descuento)).toEqual([1, 0, 0]);
  });

  test("cada unidad recibe una sola promo y gana la que más descuenta", () => {
    const pct = promo({ id: "pct", nombre: "10%", porcentaje: 10 });
    const dosXUno = promo({ id: "2x1", nombre: "2x1", tipo: "nxm", lleva: 2, paga: 1 });
    const r = aplicarPromociones([linea("a", 10, 3)], [pct, dosXUno], HOY);
    // 2x1 en dos unidades (−10) y 10% en la tercera (−1)
    expect(r.totalDescuento).toBe(11);
    expect(r.lineas[0]!.promocionId).toBe("2x1");
  });

  test("ignora promos que no están vigentes", () => {
    const p = promo({ porcentaje: 50, diasSemana: [6] });
    expect(aplicarPromociones([linea("a", 10, 1)], [p], HOY).totalDescuento).toBe(0);
  });

  test("porcentaje con centavos redondea por unidad", () => {
    const r = aplicarPromociones([linea("a", 9.99, 3)], [promo({ porcentaje: 15 })], HOY);
    // 9.99 × 15% = 1.4985 → 1.50 por unidad
    expect(r.totalDescuento).toBe(4.5);
    expect(r.total).toBe(25.47);
  });
});

describe("textos", () => {
  test("describirPromo", () => {
    expect(describirPromo(promo({ tipo: "segundo_descuento", porcentaje: 50 }))).toBe("2do a mitad de precio");
    expect(describirPromo(promo({ tipo: "segundo_descuento", porcentaje: 100 }))).toBe("2do gratis");
    expect(describirPromo(promo({ tipo: "segundo_descuento", porcentaje: 30 }))).toBe("2do con 30% de descuento");
    expect(describirPromo(promo({ tipo: "nxm", lleva: 3, paga: 2 }))).toBe("3x2");
    expect(describirPromo(promo({ tipo: "porcentaje", porcentaje: 20 }))).toBe("20% de descuento");
    expect(describirPromo(promo({ tipo: "precio_cantidad", lleva: 3, precio: 20 }))).toBe("3 por $20");
    expect(describirPromo(promo({ tipo: "precio_cantidad", lleva: 2, precio: 15.5 }))).toBe("2 por $15.50");
  });

  test("describirVigencia y estadoPromo", () => {
    expect(describirVigencia(promo({}))).toBeNull();
    expect(describirVigencia(promo({ diasSemana: [6, 0] }))).toBe("Sáb y Dom");
    expect(describirVigencia(promo({ fechaFin: "2026-12-24" }))).toMatch(/^Hasta el 24/);
    expect(estadoPromo(promo({}), HOY)).toBe("activa");
    expect(estadoPromo(promo({ activa: false }), HOY)).toBe("pausada");
    expect(estadoPromo(promo({ fechaFin: "2026-12-01" }), HOY)).toBe("vencida");
    expect(estadoPromo(promo({ fechaInicio: "2026-12-20" }), HOY)).toBe("programada");
    expect(estadoPromo(promo({ diasSemana: [6] }), HOY)).toBe("fuera_de_dia");
  });
});
