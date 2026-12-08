// Ventas guardadas en el celular cuando no hubo conexión. Viven en localStorage
// hasta que el sincronizador logra registrarlas. Cada una lleva el id de boleta
// generado en el celular, así que reenviarla nunca crea un duplicado.
import type { RegistrarBoletaArgs } from "@/app/actions/ventas";

export interface ResumenVenta {
  items: { descripcion: string; cantidad: number; pvp: number }[];
  total: number;
  /** Descuento por promociones incluido en el total */
  descuento?: number;
  metodo: string;
}

export interface VentaPendiente {
  id: string;
  eventoId: string;
  args: RegistrarBoletaArgs;
  resumen: ResumenVenta;
  creadaAt: string;
  intentos: number;
  estado: "pendiente" | "revisar";
  mensaje?: string;
}

const CLAVE = "dominga:ventas-pendientes:v1";
const EVENTO = "dominga:cola-ventas";
const VACIA: VentaPendiente[] = [];

let cacheRaw: string | null = null;
let cacheLista: VentaPendiente[] = VACIA;

function almacen(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function leerCola(): VentaPendiente[] {
  const raw = almacen()?.getItem(CLAVE) ?? null;
  if (raw === cacheRaw) return cacheLista;
  cacheRaw = raw;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    cacheLista = Array.isArray(parsed) ? (parsed as VentaPendiente[]) : VACIA;
  } catch {
    cacheLista = VACIA;
  }
  return cacheLista;
}

function guardarCola(lista: VentaPendiente[]) {
  const s = almacen();
  if (!s) return;
  if (lista.length === 0) s.removeItem(CLAVE);
  else s.setItem(CLAVE, JSON.stringify(lista));
  window.dispatchEvent(new Event(EVENTO));
}

export function encolarVenta(v: VentaPendiente) {
  guardarCola([...leerCola().filter((x) => x.id !== v.id), v]);
}

export function actualizarVenta(id: string, cambios: Partial<VentaPendiente>) {
  guardarCola(leerCola().map((v) => (v.id === id ? { ...v, ...cambios } : v)));
}

export function quitarVenta(id: string) {
  guardarCola(leerCola().filter((v) => v.id !== id));
}

export function suscribirCola(cb: () => void) {
  const alCambiarOtraPestana = (e: StorageEvent) => e.key === CLAVE && cb();
  window.addEventListener(EVENTO, cb);
  window.addEventListener("storage", alCambiarOtraPestana);
  return () => {
    window.removeEventListener(EVENTO, cb);
    window.removeEventListener("storage", alCambiarOtraPestana);
  };
}

export const colaVaciaServidor = () => VACIA;

export function nuevoId(): string {
  const c: Crypto = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  // Respaldo para navegadores viejos: UUID v4 con getRandomValues
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function conTimeout<T>(promesa: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("Tiempo de espera agotado")), ms);
    promesa.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}
