export type Celda = string | number | null;
export interface Hoja {
  nombre: string;
  filas: Celda[][];
  anchos?: number[];
}

// xlsx se importa al pedir el archivo para no cargarlo en cada página
export async function descargarExcel(nombreArchivo: string, hojas: Hoja[]) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  for (const h of hojas) {
    const ws = XLSX.utils.aoa_to_sheet(h.filas);
    if (h.anchos) ws["!cols"] = h.anchos.map((wch) => ({ wch }));
    // Excel limita el nombre de la hoja a 31 caracteres
    XLSX.utils.book_append_sheet(wb, ws, h.nombre.slice(0, 31));
  }
  XLSX.writeFile(wb, nombreArchivo);
}

export function nombreArchivoSeguro(...partes: string[]) {
  return partes
    .join("-")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}
