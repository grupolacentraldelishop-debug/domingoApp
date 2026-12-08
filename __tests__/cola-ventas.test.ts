import { beforeEach, describe, expect, test } from "bun:test";

// localStorage y eventos mínimos para correr la cola fuera del navegador
class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}
const g = globalThis as unknown as { window: unknown };
const target = new EventTarget();
g.window = Object.assign(target, { localStorage: new MemStorage() });

const { encolarVenta, leerCola, actualizarVenta, quitarVenta, suscribirCola, nuevoId, conTimeout } = await import(
  "@/lib/cola-ventas"
);
type VP = Parameters<typeof encolarVenta>[0];

const venta = (id: string): VP => ({
  id,
  eventoId: "e",
  args: {
    eventoId: "e",
    metodoPago: "efectivo",
    cliente: null,
    pideFactura: false,
    clienteIdentificacion: null,
    clienteRazonSocial: null,
    clienteEmail: null,
    clienteDireccion: null,
    clienteTelefono: null,
    items: [{ producto_id: "p", cantidad: 1 }],
    id,
  },
  resumen: { items: [{ descripcion: "Aretes", cantidad: 1, pvp: 10 }], total: 10, metodo: "efectivo" },
  creadaAt: "2026-12-07T20:00:00Z",
  intentos: 0,
  estado: "pendiente",
});

describe("cola de ventas", () => {
  beforeEach(() => {
    for (const v of leerCola()) quitarVenta(v.id);
  });

  test("agrega, actualiza y quita sin duplicar por id", () => {
    encolarVenta(venta("a"));
    encolarVenta(venta("b"));
    encolarVenta(venta("a"));
    expect(leerCola().map((v) => v.id)).toEqual(["b", "a"]);
    actualizarVenta("b", { estado: "revisar", mensaje: "sin stock" });
    expect(leerCola().find((v) => v.id === "b")?.estado).toBe("revisar");
    quitarVenta("a");
    quitarVenta("b");
    expect(leerCola()).toEqual([]);
  });

  test("leerCola devuelve la misma referencia si nada cambió", () => {
    encolarVenta(venta("c"));
    expect(leerCola()).toBe(leerCola());
  });

  test("avisa a los suscriptores", () => {
    let avisos = 0;
    const off = suscribirCola(() => avisos++);
    encolarVenta(venta("d"));
    quitarVenta("d");
    off();
    encolarVenta(venta("e"));
    expect(avisos).toBe(2);
  });
});

describe("utilidades", () => {
  test("nuevoId genera UUID v4", () => {
    expect(nuevoId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  test("conTimeout rechaza si tarda demasiado", async () => {
    const lenta = new Promise((r) => setTimeout(() => r("ok"), 50));
    await expect(conTimeout(lenta, 5)).rejects.toThrow("Tiempo de espera agotado");
    await expect(conTimeout(Promise.resolve(1), 50)).resolves.toBe(1);
  });
});
