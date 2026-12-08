import { describe, expect, test } from "bun:test";
import { cuadre, diaLocal, resumenDia, resumenMarcasDia, textoDiferencia, type BoletaCaja } from "@/lib/caja";

describe("diaLocal", () => {
  test("usa la hora de Ecuador (UTC-5)", () => {
    expect(diaLocal("2026-11-02T03:30:00Z")).toBe("2026-11-01");
    expect(diaLocal("2026-11-02T05:00:00Z")).toBe("2026-11-02");
  });
});

describe("resumenDia", () => {
  const b = (fecha: string, metodo: string, total: number, estado = "activa", vendedora: string | null = "Vicky"): BoletaCaja => ({
    fecha,
    metodo_pago: metodo,
    total_pvp: total,
    estado,
    vendedora,
  });
  const boletas = [
    b("2026-11-01T15:00:00Z", "efectivo", 10.1),
    b("2026-11-01T16:00:00Z", "efectivo", 20.2, "activa", "Dome"),
    b("2026-11-01T17:00:00Z", "tarjeta", 30),
    b("2026-11-01T18:00:00Z", "transferencia", 40, "anulada"),
    b("2026-11-02T03:00:00Z", "transferencia", 5), // 1 nov 22:00 en Ecuador
    b("2026-11-02T15:00:00Z", "efectivo", 99), // otro día
  ];

  test("suma por método sin contar anuladas ni otros días", () => {
    const r = resumenDia(boletas, "2026-11-01");
    expect(r.porMetodo.efectivo).toEqual({ boletas: 2, total: 30.3 });
    expect(r.porMetodo.tarjeta).toEqual({ boletas: 1, total: 30 });
    expect(r.porMetodo.transferencia).toEqual({ boletas: 1, total: 5 });
    expect(r.total).toBe(65.3);
    expect(r.boletas).toBe(4);
    expect(r.anuladas).toBe(1);
  });

  test("agrupa por vendedora, de mayor a menor", () => {
    const r = resumenDia(boletas, "2026-11-01");
    expect(r.porVendedora).toEqual([
      { nombre: "Vicky", boletas: 3, total: 45.1 },
      { nombre: "Dome", boletas: 1, total: 20.2 },
    ]);
  });

  test("día sin ventas", () => {
    const r = resumenDia(boletas, "2026-12-25");
    expect(r.total).toBe(0);
    expect(r.porVendedora).toEqual([]);
  });
});

describe("cuadre", () => {
  test("esperado = fondo + ventas en efectivo", () => {
    expect(cuadre(20, 30.3, 50.3)).toEqual({ esperado: 50.3, diferencia: 0 });
    expect(cuadre(20, 30.3, 45)).toEqual({ esperado: 50.3, diferencia: -5.3 });
    expect(cuadre(0, 10, 12.5)).toEqual({ esperado: 10, diferencia: 2.5 });
  });

  test("texto de la diferencia", () => {
    expect(textoDiferencia(0)).toBe("Cuadra");
    expect(textoDiferencia(2)).toBe("Sobra");
    expect(textoDiferencia(-2)).toBe("Falta");
  });
});

describe("resumenMarcasDia", () => {
  const base = {
    expositor_id: "m1",
    marca: "Gorki",
    pvp: 20,
    descuento: 0,
    margen_marca: 14,
    margen_dominga: 6,
    fecha: "2026-12-07T20:00:00Z",
    estado: "activa",
  };

  test("agrupa por marca, suma descuentos y deja fuera anuladas y otros días", () => {
    const r = resumenMarcasDia(
      [
        base,
        { ...base, pvp: 30, descuento: 10, margen_marca: 21, margen_dominga: 9 },
        { ...base, estado: "anulada" },
        { ...base, fecha: "2026-12-06T20:00:00Z" },
        { ...base, expositor_id: "m2", marca: "Tulip", pvp: 5, margen_marca: 3.5, margen_dominga: 1.5 },
      ],
      "2026-12-07"
    );
    expect(r).toEqual([
      { expositorId: "m1", marca: "Gorki", vendido: 50, descuento: 10, marcaTotal: 35, dominga: 15 },
      { expositorId: "m2", marca: "Tulip", vendido: 5, descuento: 0, marcaTotal: 3.5, dominga: 1.5 },
    ]);
  });
});
