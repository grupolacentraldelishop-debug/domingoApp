import { describe, expect, test } from "bun:test";
import { normalizarNombre, posiblesDuplicados } from "@/lib/marcas";

describe("normalizarNombre", () => {
  test("ignora mayúsculas, tildes, espacios y signos", () => {
    expect(normalizarNombre("Sacada de Fá ")).toBe("sacadadefa");
    expect(normalizarNombre("Poli lunar")).toBe(normalizarNombre("Poli Lunar"));
    expect(normalizarNombre("Toño Loose")).toBe("tonoloose");
    expect(normalizarNombre("Cháchara")).toBe("chachara");
  });
});

describe("posiblesDuplicados", () => {
  const m = (id: string, nombre: string) => ({ id, nombre });

  test("detecta nombres con apellido o en otro orden", () => {
    const pares = posiblesDuplicados([
      m("1", "Gorki"),
      m("2", "Gorki - Sebastián Molina"),
      m("3", "Dominga Vitrina"),
      m("4", "Vitrina Dominga"),
      m("5", "Titipots"),
    ]);
    expect(pares.map((p) => [p.a.id, p.b.id])).toEqual([
      ["1", "2"],
      ["3", "4"],
    ]);
  });

  test("no sugiere nombres cortos ni marcas distintas", () => {
    expect(posiblesDuplicados([m("1", "Nua"), m("2", "Nuance"), m("3", "Tulip"), m("4", "Theodora")])).toEqual([]);
  });
});
