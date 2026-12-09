import { describe, expect, test } from "bun:test";
import { aNumero, aplicarDecisionIva, descripcionProducto, leerOrdenIngreso } from "../lib/orden-ingreso";

const conIva: unknown[][] = [
  ["DOMINGA S.A.S"],
  ["ORDEN DE INGRESO"],
  [null, null, null, "Fecha", "17/7/2026"],
  [null, null, null, "Nombre de la marca", "Jaybee Jeans"],
  ["item", "Código", "foto/descripción", "Nombre", "Cantidad", "Márgen MARCA 70%", "Márgen Dominga 30%", "Precio sin IVA", "IVA", "PVP + IVA"],
  [null, null, null, null, null, 0, 0, 0, 0],
  [1, "JB-LS-ZEB-MAG-M", "Magenta; M", "Loose Shirt Zebra", 1, 28, 12, 40, 6, 46],
  [2, "JB-SH-STR-NB-S", "Rayas negro y blanco; S", "Bermuda Strokes", 2, 24.5, 10.5, 35, 5.25, 40.25],
  [3, "JB-X", "Sin precio", "Camisa", null, null, null, null, null, null],
  ["TOTAL", null, null, null, 4, null, null, 75, 11.25, 86.25],
  [4, "NO-DEBE", "x", "Después del total", 1, 1, 1, 1, 1, 1],
];

const sinIva: unknown[][] = [
  ["DOMNGA S.A.S"],
  [null, null, null, "Nombre de la marca"],
  ["item", "Código", "foto/descripción", "Nombre", "Cantidad", "Márgen MARCA 70%", "Márgen Dominga 30%", "PVP "],
  ["Ej:", "Anz-2233", "camisa azul", "Camisa botones", 2, 700, 30, 100],
  [1, "Q-1", "Kero, esmalte cobre", "Kero Venus", 2, 31.5, 13.5, 45, null, 63],
  [2, "Q-2", "Vaso, esmalte blanco", "Vaso Loba Andina", "1", "28", "12", "$40,00"],
];

describe("leerOrdenIngreso", () => {
  test("orden con IVA: columnas, total y filas sin precio", () => {
    const r = leerOrdenIngreso(conIva, { nombre: "Jaybee", tieneIva: true, comision: 30 })!;
    expect(r.productos).toEqual([
      { codigo: "JB-LS-ZEB-MAG-M", detalle: "Magenta; M", nombre: "Loose Shirt Zebra", cantidad: 1, pvp: 46 },
      { codigo: "JB-SH-STR-NB-S", detalle: "Rayas negro y blanco; S", nombre: "Bermuda Strokes", cantidad: 2, pvp: 40.25 },
      { codigo: "JB-X", detalle: "Sin precio", nombre: "Camisa", cantidad: 1, pvp: null },
    ]);
    expect(r.advertencias.some((a) => a.includes("Sin precio") && a.includes("JB-X"))).toBe(true);
    expect(r.advertencias.some((a) => a.includes("Sin cantidad"))).toBe(true);
    // La orden calcula el margen sobre el precio sin IVA ($28); según las reglas va sobre el PVP ($32,20)
    expect(r.advertencias.some((a) => a.includes("$32,20 y no $28,00"))).toBe(true);
    expect(r.conflictoIva).toBeNull();
    expect(r.advertencias.some((a) => a.includes("dice que es de"))).toBe(false);
  });

  test("orden sin IVA: salta el ejemplo y lee precios como texto", () => {
    const r = leerOrdenIngreso(sinIva, { nombre: "Quinde", tieneIva: false, comision: 30 })!;
    expect(r.productos.map((p) => [p.codigo, p.cantidad, p.pvp])).toEqual([
      ["Q-1", 2, 45],
      ["Q-2", 1, 40],
    ]);
    expect(r.advertencias).toEqual([]);
  });

  test("marca sin IVA con orden con IVA: no elige sola, deja las dos opciones", () => {
    const r = leerOrdenIngreso(conIva, { nombre: "Gorki", tieneIva: false, comision: 30 })!;
    expect(r.advertencias.some((a) => a.includes('"Jaybee Jeans"'))).toBe(true);
    expect(r.conflictoIva).toEqual({ ordenConIva: true });
    expect(r.productos.map((p) => p.pvp)).toEqual([null, null, null]);
    // Mantener sin IVA: precio sin IVA de la orden. Cambiar a con IVA: PVP + IVA de la orden
    expect(aplicarDecisionIva(r.productos, "mantener").map((p) => p.pvp)).toEqual([40, 35, null]);
    expect(aplicarDecisionIva(r.productos, "cambiar").map((p) => p.pvp)).toEqual([46, 40.25, null]);
  });

  test("marca con IVA con orden sin IVA: mantener suma el 15%, cambiar usa la orden", () => {
    const r = leerOrdenIngreso(sinIva, { nombre: "Quinde", tieneIva: true, comision: 30 })!;
    expect(r.conflictoIva).toEqual({ ordenConIva: false });
    expect(aplicarDecisionIva(r.productos, "mantener").map((p) => p.pvp)).toEqual([51.75, 46]);
    expect(aplicarDecisionIva(r.productos, "cambiar").map((p) => p.pvp)).toEqual([45, 40]);
    expect(r.advertencias).toEqual([]);
  });

  test("si no hay encabezados reconocibles devuelve null", () => {
    expect(leerOrdenIngreso([["hola"], ["1", "2"]], { nombre: "X", tieneIva: false, comision: 30 })).toBeNull();
  });
});

test("aNumero", () => {
  expect(aNumero("$1.140,50")).toBe(1140.5);
  expect(aNumero("1,140.50")).toBe(1140.5);
  expect(aNumero("40,25")).toBe(40.25);
  expect(aNumero("")).toBeNull();
  expect(aNumero("abc")).toBeNull();
});

test("descripcionProducto", () => {
  expect(descripcionProducto({ nombre: "Camisa Boxy", detalle: "Cuadros; S" })).toBe("Camisa Boxy – Cuadros; S");
  expect(descripcionProducto({ nombre: "", detalle: "Solo detalle" })).toBe("Solo detalle");
});
