import { describe, expect, test } from "bun:test";
import { esErrorDeRed, mensajeAmigable } from "@/lib/errores";

describe("mensajeAmigable", () => {
  test("stock agotado y stock parcial", () => {
    expect(
      mensajeAmigable({ code: "P0001", message: 'Stock insuficiente para "Aretes luna": disponibles 0, solicitados 1' })
    ).toBe('"Aretes luna" ya se vendió y no queda stock. Quítalo del carrito.');
    expect(
      mensajeAmigable({ code: "P0001", message: 'Stock insuficiente para "Bolso": disponibles 2, solicitados 3' })
    ).toBe('De "Bolso" solo quedan 2 y se pidieron 3. Baja la cantidad.');
  });

  test("permisos", () => {
    expect(mensajeAmigable({ code: "42501", message: "new row violates row-level security policy" })).toMatch(
      /no tiene permiso/
    );
    expect(mensajeAmigable({ message: "No autorizado para registrar ventas en este evento" })).toMatch(/no tiene permiso/);
  });

  test("restricciones de la base", () => {
    expect(mensajeAmigable({ code: "23503", message: "violates foreign key constraint" })).toMatch(/No se puede borrar/);
    expect(mensajeAmigable({ code: "23505", message: "duplicate key value" })).toBe("Ya existe un registro con esos datos.");
    expect(
      mensajeAmigable({ code: "23514", message: 'violates check constraint "vendidos_lte_cantidad"' })
    ).toMatch(/unidades ya vendidas/);
    expect(mensajeAmigable({ code: "23514", message: 'violates check constraint "productos_pvp_check"' })).toMatch(
      /no es válido/
    );
  });

  test("sesión y red", () => {
    expect(mensajeAmigable({ code: "PGRST301", message: "JWT expired" })).toMatch(/sesión expiró/);
    expect(mensajeAmigable({ message: "TypeError: Failed to fetch" })).toMatch(/No hay conexión/);
  });

  test("cualquier otro error da un mensaje genérico, sin texto técnico", () => {
    const m = mensajeAmigable({ code: "XX000", message: "internal error at line 42" });
    expect(m).not.toMatch(/line 42/);
    expect(mensajeAmigable(null)).toMatch(/Intenta de nuevo/);
  });
});

describe("esErrorDeRed", () => {
  test("detecta fallas de conexión", () => {
    expect(esErrorDeRed(new TypeError("Failed to fetch"))).toBe(true);
    expect(esErrorDeRed(new Error("Load failed"))).toBe(true);
    expect(esErrorDeRed(new Error("Tiempo de espera agotado"))).toBe(true);
    expect(esErrorDeRed(new Error("Stock insuficiente"))).toBe(false);
  });
});
