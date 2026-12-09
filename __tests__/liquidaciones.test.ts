import { describe, expect, test } from "bun:test";
import {
  mesesCerrables,
  mesTerminado,
  nombreMes,
  periodoTexto,
  previsualizarCorte,
  type ParticipacionCorte,
  type VentaPendiente,
} from "@/lib/liquidaciones";

const part = (id: string, extra: Partial<ParticipacionCorte> = {}): ParticipacionCorte => ({
  id,
  nombre: id,
  marcaId: `m-${id}`,
  esDominga: false,
  estado: "confirmado",
  fee: 0,
  envio: 0,
  yaCortada: false,
  ...extra,
});

const venta = (expositor_id: string, pvp: number, comision = 30, descuento = 0): VentaPendiente => {
  const dominga = Math.round(pvp * comision) / 100;
  return { expositor_id, cantidad: 1, pvp, descuento, margen_dominga: dominga, margen_marca: pvp - dominga };
};

describe("meses", () => {
  test("nombre y meses cerrables desde diciembre 2026", () => {
    expect(nombreMes("2026-12")).toBe("diciembre 2026");
    expect(mesesCerrables("2026-12-08")).toEqual(["2026-12"]);
    expect(mesesCerrables("2027-02-01")).toEqual(["2027-02", "2027-01", "2026-12"]);
    expect(mesTerminado("2026-12", "2026-12-31")).toBe(false);
    expect(mesTerminado("2026-12", "2027-01-01")).toBe(true);
  });

  test("texto del período", () => {
    expect(periodoTexto({ tipo: "mes_vitrina", mes: "2026-12", periodo_inicio: "2026-12-01", periodo_fin: "2026-12-31" })).toBe(
      "Vitrina · diciembre 2026"
    );
    expect(periodoTexto({ tipo: "evento", mes: null, periodo_inicio: "2026-12-11", periodo_fin: "2026-12-13" })).toMatch(
      /^Pop-up · 11 .+ – 13 .+ 2026$/
    );
  });
});

describe("previsualizarCorte", () => {
  test("evento: descuenta stand si no está pagado y el envío", () => {
    const r = previsualizarCorte(
      "evento",
      [part("a", { fee: 50, envio: 5 }), part("b", { fee: 50, estado: "pagado" }), part("c")],
      [venta("a", 100), venta("b", 20)],
      new Map(),
      new Map()
    );
    expect(r.map((c) => [c.expositorId, c.cobrado, c.marca, c.cargos, c.final])).toEqual([
      ["a", 100, 70, 55, 15],
      ["b", 20, 14, 0, 14],
    ]);
  });

  test("Vitrina: fee mensual una vez por mes; productos propios no se liquidan", () => {
    const r = previsualizarCorte(
      "mes_vitrina",
      [part("a", { fee: 10 }), part("b", { fee: 10, yaCortada: true }), part("d", { esDominga: true })],
      [venta("a", 50), venta("b", 30), venta("d", 8, 100)],
      new Map(),
      new Map()
    );
    expect(r.map((c) => [c.expositorId, c.cargos, c.final])).toEqual([
      ["a", 10, 25],
      ["b", 0, 21],
    ]);
  });

  test("ajustes y saldo acumulado entran una sola vez por marca", () => {
    const r = previsualizarCorte(
      "mes_vitrina",
      [part("a", { marcaId: "m" }), part("b", { marcaId: "m" })],
      [venta("a", 10), venta("b", 10)],
      new Map([["m", -21]]),
      new Map([["m", 14]])
    );
    expect(r.map((c) => [c.ajustes, c.saldoAnterior, c.final])).toEqual([
      [-21, 14, 0],
      [0, 0, 7],
    ]);
  });

  test("un corte negativo pasa a la siguiente participación de la marca", () => {
    const r = previsualizarCorte(
      "evento",
      [part("a", { marcaId: "m", fee: 50 }), part("b", { marcaId: "m" })],
      [venta("a", 20), venta("b", 100)],
      new Map(),
      new Map()
    );
    expect(r.map((c) => [c.final, c.saldoAnterior])).toEqual([
      [-36, 0],
      [34, -36],
    ]);
  });
});
