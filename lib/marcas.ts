// Fichas de marca: una por marca real, con una participación (expositor) por espacio.

const DE = "áéíóúüñÁÉÍÓÚÜÑàèìòùÀÈÌÒÙ";
const A = "aeiouunAEIOUUNaeiouAEIOU";

/** Igual que normalizar_nombre() en la base: sin tildes, mayúsculas, espacios ni signos */
export function normalizarNombre(nombre: string): string {
  let r = "";
  for (const c of nombre) {
    const i = DE.indexOf(c);
    r += i >= 0 ? A[i] : c;
  }
  return r.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}

function palabras(nombre: string): string {
  return nombre
    .split(/[\s\-–—·,]+/)
    .map(normalizarNombre)
    .filter(Boolean)
    .sort()
    .join(" ");
}

export interface MarcaBasica {
  id: string;
  nombre: string;
}

export interface ParDuplicado<T extends MarcaBasica> {
  a: T;
  b: T;
  motivo: string;
}

/**
 * Pares de fichas que parecen la misma marca. Solo sugiere: la decisión de
 * unirlas es de una admin.
 */
export function posiblesDuplicados<T extends MarcaBasica>(marcas: T[]): ParDuplicado<T>[] {
  const pares: ParDuplicado<T>[] = [];
  for (let i = 0; i < marcas.length; i++) {
    for (let j = i + 1; j < marcas.length; j++) {
      const a = marcas[i]!;
      const b = marcas[j]!;
      const na = normalizarNombre(a.nombre);
      const nb = normalizarNombre(b.nombre);
      const [corto, largo] = na.length <= nb.length ? [na, nb] : [nb, na];
      if (corto.length >= 4 && largo.startsWith(corto)) {
        pares.push({ a, b, motivo: "Un nombre empieza con el otro" });
      } else if (palabras(a.nombre) === palabras(b.nombre)) {
        pares.push({ a, b, motivo: "Mismas palabras en otro orden" });
      }
    }
  }
  return pares;
}
