import { describe, expect, test } from "bun:test";
import { proponerReparto, sumaReparto, textoDesglose, textoPagoWhatsApp } from "../lib/pagos";

const pendientes = [
  { id: "dic", periodo: "Pop-up Navidad", periodoFin: "2026-12-13", saldo: 40 },
  { id: "nov", periodo: "Vitrina noviembre", periodoFin: "2026-11-30", saldo: 100 },
];

describe("proponerReparto", () => {
  test("cubre primero lo más antiguo", () => {
    expect(proponerReparto(130, pendientes)).toEqual({ nov: 100, dic: 30 });
  });

  test("con una liquidación elegida, esa va primero", () => {
    expect(proponerReparto(50, pendientes, "dic")).toEqual({ dic: 40, nov: 10 });
  });

  test("no reparte más de lo que se debe", () => {
    const r = proponerReparto(500, pendientes);
    expect(r).toEqual({ nov: 100, dic: 40 });
    expect(sumaReparto(r)).toBe(140);
  });

  test("redondea a centavos sin perder nada", () => {
    const r = proponerReparto(0.3, [
      { id: "a", periodo: "", periodoFin: "2026-01-01", saldo: 0.1 },
      { id: "b", periodo: "", periodoFin: "2026-01-02", saldo: 0.2 },
    ]);
    expect(r).toEqual({ a: 0.1, b: 0.2 });
    expect(sumaReparto(r)).toBe(0.3);
  });

  test("monto cero no reparte", () => {
    expect(sumaReparto(proponerReparto(0, pendientes))).toBe(0);
  });
});

describe("textos", () => {
  test("desglose con total cuando son varias", () => {
    const t = textoDesglose([
      { periodo: "Vitrina noviembre", monto: 100 },
      { periodo: "Pop-up Navidad", monto: 30 },
    ]);
    expect(t).toContain("Vitrina noviembre: $100");
    expect(t).toContain("Total: $130");
  });

  test("sin total cuando es una sola", () => {
    expect(textoDesglose([{ periodo: "Vitrina noviembre", monto: 100 }])).not.toContain("Total");
  });

  test("mensaje de WhatsApp", () => {
    const t = textoPagoWhatsApp("Titipots", { monto: 130, metodo: "transferencia", fecha: "2026-12-05", comprobante: "TR-1" }, [
      { periodo: "Vitrina noviembre", monto: 130 },
    ]);
    expect(t).toContain("por transferencia (comprobante TR-1)");
  });
});
