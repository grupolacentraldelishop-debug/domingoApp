import { calcularMargenes } from "./calculos";
import { normalizarNombre } from "./marcas";

/** Una fila de la orden de ingreso, con las mismas columnas que el Excel */
export interface FilaIngreso {
  codigo: string | null;
  /** Columna "foto/descripción": color, talla, detalles */
  detalle: string;
  nombre: string;
  cantidad: number;
  /** Precio final que paga el cliente (con IVA si la marca lo cobra); null hasta decidir el IVA si hay conflicto */
  pvp: number | null;
  /** Solo si la orden no coincide con el IVA de la marca: el precio según lo que se decida */
  opciones?: { mantener: number | null; cambiar: number | null };
}

/** La orden trae precios con IVA y la marca está sin IVA (ordenConIva = true), o al revés */
export interface ConflictoIva {
  ordenConIva: boolean;
}

export type DecisionIva = "mantener" | "cambiar";

export interface LecturaOrden {
  productos: FilaIngreso[];
  advertencias: string[];
  notas: string;
  conflictoIva: ConflictoIva | null;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Precio de una fila según el IVA de la orden y el de la marca. Si no coinciden no se elige
 * nada: se dejan las dos opciones para que la admin decida.
 * - mantener: la marca sigue como está y el precio se ajusta (marca con IVA: +15%; sin IVA: precio sin IVA)
 * - cambiar: la marca pasa a tener el IVA de la orden y se usan los precios de la orden tal cual
 */
export function precioSegunIva(
  precio: { conIva: number | null; sinIva: number | null },
  ordenConIva: boolean,
  marcaConIva: boolean
): Pick<FilaIngreso, "pvp" | "opciones"> {
  const { conIva, sinIva } = precio;
  if (ordenConIva === marcaConIva) return { pvp: ordenConIva ? conIva : sinIva };
  const mantener = marcaConIva
    ? sinIva !== null ? r2(sinIva * 1.15) : null
    : sinIva ?? (conIva !== null ? r2(conIva / 1.15) : null);
  return { pvp: null, opciones: { mantener, cambiar: ordenConIva ? conIva : sinIva } };
}

/** Aplica la decisión sobre el IVA a todas las filas */
export function aplicarDecisionIva<T extends FilaIngreso>(productos: T[], decision: DecisionIva): T[] {
  return productos.map((p) => (p.opciones ? { ...p, pvp: p.opciones[decision] } : p));
}

const norm = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const texto = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

/** Convierte "$1.140,50", "46", 46 o "40,25" en número; null si no es un número */
export function aNumero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = texto(v).replace(/[$\s]/g, "");
  if (!s) return null;
  const coma = s.lastIndexOf(",");
  const punto = s.lastIndexOf(".");
  if (coma > -1 && punto > -1) {
    // El separador que va al final es el decimal
    s = coma > punto ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (coma > -1) {
    s = s.replace(",", ".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Une nombre y detalle como se guarda la descripción del producto */
export function descripcionProducto(p: Pick<FilaIngreso, "nombre" | "detalle">): string {
  const nombre = texto(p.nombre);
  const detalle = texto(p.detalle);
  if (nombre && detalle) return `${nombre} – ${detalle}`;
  return nombre || detalle;
}

/** Una fila se puede importar si tiene nombre o detalle y precio */
export const esValido = (p: Pick<FilaIngreso, "nombre" | "detalle" | "pvp">) =>
  !!descripcionProducto(p) && p.pvp != null && p.pvp > 0;

type Columna = "item" | "codigo" | "detalle" | "nombre" | "cantidad" | "margenMarca" | "margenDominga" | "sinIva" | "iva" | "pvp";

function tipoColumna(h: string): Columna | null {
  if (!h) return null;
  if (h === "item" || h === "#" || h === "n" || h === "no") return "item";
  if (h.startsWith("codigo") || h === "sku") return "codigo";
  if (h.startsWith("foto") || h.startsWith("descripcion") || h === "detalle") return "detalle";
  if (h.startsWith("nombre") || h === "producto") return "nombre";
  if (h.startsWith("cantidad") || h === "cant" || h === "cant.") return "cantidad";
  if (h.startsWith("margen marca")) return "margenMarca";
  if (h.startsWith("margen dominga")) return "margenDominga";
  if (h.startsWith("precio sin iva") || h === "precio base") return "sinIva";
  if (h === "iva") return "iva";
  if (h.startsWith("pvp") || h.startsWith("precio final") || h === "precio") return "pvp";
  return null;
}

/**
 * Lee la "Orden de ingreso" de Dominga (o cualquier tabla con columnas Código/Nombre,
 * Cantidad y PVP) sin usar IA. Devuelve null si no encuentra la fila de encabezados.
 */
export function leerOrdenIngreso(
  filas: unknown[][],
  marca: { nombre: string; tieneIva: boolean; comision: number }
): LecturaOrden | null {
  let fila = -1;
  let cols: Partial<Record<Columna, number>> = {};
  let pvpConIva = false;
  for (let i = 0; i < Math.min(filas.length, 40) && fila < 0; i++) {
    const c: Partial<Record<Columna, number>> = {};
    let conIva = false;
    (filas[i] ?? []).forEach((v, j) => {
      const h = norm(v).replace(/[:*]/g, "").trim();
      const t = tipoColumna(h);
      if (t && c[t] === undefined) {
        c[t] = j;
        if (t === "pvp" && h.includes("iva")) conIva = true;
      }
    });
    const tienePrecio = c.pvp !== undefined || c.sinIva !== undefined;
    if ((c.nombre !== undefined || c.codigo !== undefined) && c.cantidad !== undefined && tienePrecio) {
      fila = i;
      cols = c;
      pvpConIva = conIva;
    }
  }
  if (fila < 0) return null;

  const advertencias: string[] = [];
  const celda = (r: unknown[], k: Columna) => (cols[k] === undefined ? undefined : r[cols[k]!]);

  // "Nombre de la marca" en la cabecera de la orden
  for (const r of filas.slice(0, fila)) {
    const j = r.findIndex((v) => norm(v).startsWith("nombre de la marca"));
    if (j < 0) continue;
    const valor = texto(r.slice(j + 1).find((v) => texto(v)));
    if (valor) {
      const a = normalizarNombre(valor);
      const b = normalizarNombre(marca.nombre);
      if (a && b && !a.includes(b) && !b.includes(a)) {
        advertencias.push(`La orden dice que es de "${valor}", pero estás importando a ${marca.nombre}.`);
      }
    }
    break;
  }

  const productos: FilaIngreso[] = [];
  const sinPrecio: string[] = [];
  const sinCantidad: string[] = [];
  let diferenciaMargen: { orden: number; app: number } | null = null;
  const conflicto = pvpConIva !== marca.tieneIva;

  for (const r of filas.slice(fila + 1)) {
    const item = norm(celda(r, "item"));
    const codigo = texto(celda(r, "codigo")) || null;
    const nombre = texto(celda(r, "nombre"));
    const detalle = texto(celda(r, "detalle"));
    const marcaFila = [item, norm(codigo), norm(nombre)];
    if (marcaFila.some((t) => t.startsWith("total"))) break;
    if (item.startsWith("ej")) continue;
    if (!nombre && !detalle && !codigo) continue;

    const positivo = (n: number | null) => (n !== null && n > 0 ? r2(n) : null);
    const colSinIva = positivo(aNumero(celda(r, "sinIva")));
    const colPvp = positivo(aNumero(celda(r, "pvp")));
    // Precios tal como los trae la orden
    const precio = pvpConIva
      ? { conIva: colPvp ?? (colSinIva !== null ? r2(colSinIva * 1.15) : null), sinIva: colSinIva }
      : { conIva: null, sinIva: colPvp ?? colSinIva };
    const { pvp, opciones } = precioSegunIva(precio, pvpConIva, marca.tieneIva);

    let cantidad = aNumero(celda(r, "cantidad"));
    const etiqueta = codigo ?? (descripcionProducto({ nombre, detalle }) || "sin nombre");
    if (cantidad === null || cantidad <= 0) {
      sinCantidad.push(etiqueta);
      cantidad = 1;
    }
    if (precio.conIva === null && precio.sinIva === null) sinPrecio.push(etiqueta);

    const margenOrden = aNumero(celda(r, "margenMarca"));
    if (!conflicto && !diferenciaMargen && pvp !== null && margenOrden !== null && margenOrden > 0) {
      const app = calcularMargenes(pvp, marca.comision, marca.tieneIva).margenMarca;
      if (Math.abs(app - margenOrden) >= 0.01) {
        diferenciaMargen = { orden: margenOrden, app };
      }
    }

    productos.push({ codigo, detalle, nombre, cantidad: Math.round(cantidad), pvp, ...(opciones ? { opciones } : {}) });
  }

  if (sinPrecio.length) advertencias.push(`Sin precio (complétalo en la tabla): ${sinPrecio.join(", ")}.`);
  if (sinCantidad.length) advertencias.push(`Sin cantidad, se puso 1: ${sinCantidad.join(", ")}.`);
  const f = (n: number) => `$${n.toFixed(2).replace(".", ",")}`;
  if (diferenciaMargen) {
    advertencias.push(
      `Los márgenes de la orden no siguen las reglas: a la marca le toca el ${100 - marca.comision}% del PVP` +
        `${marca.tieneIva ? " con IVA incluido" : ""}. La tabla ya muestra los márgenes correctos ` +
        `(ej. ${f(diferenciaMargen.app)} y no ${f(diferenciaMargen.orden)}).`
    );
  }

  const unidades = productos.reduce((s, p) => s + p.cantidad, 0);
  return {
    productos,
    advertencias,
    notas: `Leído directo de la orden: ${productos.length} ${productos.length === 1 ? "producto" : "productos"}, ${unidades} ${unidades === 1 ? "unidad" : "unidades"}.`,
    conflictoIva: conflicto ? { ordenConIva: pvpConIva } : null,
  };
}
