import { describe, expect, test } from "bun:test";
import { calcularMovimientos, cobradoPorMetodo, deudaPorMarca } from "../lib/cuentas";

const inicio = {
  banco: { fecha: "2026-12-01", monto: 1000 },
  efectivo: { fecha: "2026-12-01", monto: 50 },
};

describe("calcularMovimientos", () => {
  const r = calcularMovimientos({
    inicio,
    ventas: [
      { dia: "2026-12-11", metodo: "efectivo", total: 30, verificada: false },
      { dia: "2026-12-11", metodo: "tarjeta", total: 45.5, verificada: false },
      { dia: "2026-12-12", metodo: "transferencia", total: 20, verificada: true },
      { dia: "2026-12-12", metodo: "transferencia", total: 15, verificada: false },
      // Antes de la fecha de inicio: no cuenta
      { dia: "2026-11-30", metodo: "efectivo", total: 999, verificada: false },
    ],
    pagosMarca: [
      { fecha: "2026-12-14", metodo: "transferencia", monto: 100 },
      { fecha: "2026-12-14", metodo: "efectivo", monto: 10 },
    ],
    pagosGasto: [
      { fecha: "2026-12-05", cuenta: "banco", monto: 500 },
      { fecha: "2026-12-05", cuenta: "efectivo", monto: 5.25 },
      // Gasto anterior sin cuenta: no entra en ninguna
      { fecha: "2026-06-06", cuenta: null, monto: 40 },
    ],
  });

  test("banco: inicial + tarjeta + transferencias verificadas − pagos − gastos", () => {
    const banco = r.cuentas.find((x) => x.cuenta === "banco")!;
    expect(banco.ventas).toBe(65.5);
    expect(banco.saldo).toBe(1000 + 65.5 - 100 - 500);
  });

  test("efectivo", () => {
    const ef = r.cuentas.find((x) => x.cuenta === "efectivo")!;
    expect(ef.saldo).toBe(50 + 30 - 10 - 5.25);
  });

  test("transferencias sin verificar quedan aparte y el total suma las dos cuentas", () => {
    expect(r.porVerificar).toBe(15);
    expect(r.total).toBe(465.5 + 64.75);
  });

  test("cada cuenta puede empezar en otra fecha", () => {
    const r2 = calcularMovimientos({
      inicio: { banco: { fecha: "2026-12-10", monto: 0 }, efectivo: { fecha: "2026-12-01", monto: 0 } },
      ventas: [{ dia: "2026-12-05", metodo: "tarjeta", total: 10, verificada: false }],
      pagosMarca: [],
      pagosGasto: [],
    });
    expect(r2.total).toBe(0);
  });
});

describe("deudaPorMarca", () => {
  test("suma liquidado y ventas sin corte, y separa a las que deben", () => {
    const { aMarcas, marcasNosDeben } = deudaPorMarca(
      [
        { marcaId: "a", marca: "Titipots", saldo: 81 },
        { marcaId: "b", marca: "Nura", saldo: -12 },
      ],
      [
        { marcaId: "a", marca: "Titipots", monto: 14 },
        { marcaId: "c", marca: "Poli", monto: 31.5 },
        { marcaId: "b", marca: "Nura", monto: 5 },
      ]
    );
    expect(aMarcas).toEqual([
      { marcaId: "a", marca: "Titipots", liquidado: 81, sinCorte: 14, total: 95 },
      { marcaId: "c", marca: "Poli", liquidado: 0, sinCorte: 31.5, total: 31.5 },
    ]);
    expect(marcasNosDeben).toEqual([{ marcaId: "b", marca: "Nura", monto: 7 }]);
  });
});

describe("cobradoPorMetodo", () => {
  test("agrupa y marca lo no verificado", () => {
    const r = cobradoPorMetodo([
      { metodo: "transferencia", total: 20, verificada: true },
      { metodo: "transferencia", total: 15, verificada: false },
      { metodo: "efectivo", total: 10, verificada: false },
    ]);
    expect(r[0]).toEqual({ metodo: "transferencia", total: 35, sinVerificar: 15, boletas: 2 });
    expect(r[1]?.metodo).toBe("efectivo");
  });
});
