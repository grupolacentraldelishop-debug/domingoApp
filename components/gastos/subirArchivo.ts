import { guardarArchivoGasto } from "@/app/actions/gastos";
import { createClient } from "@/lib/supabase/client";

/** Sube la foto o PDF de la factura/recibo y la guarda en el gasto */
export async function subirArchivoGasto(gastoId: string, file: File, eventoId: string | null): Promise<string | null> {
  if (file.size > 10 * 1024 * 1024) return "El archivo pesa más de 10 MB.";
  const limpio = file.name.normalize("NFD").replace(/[^\w.-]+/g, "-").slice(-80);
  const ruta = `${gastoId}/${Date.now()}-${limpio}`;
  const { error } = await createClient().storage.from("gastos").upload(ruta, file, { contentType: file.type });
  if (error) return "No se pudo subir el archivo. Revisa la conexión e intenta de nuevo.";
  const res = await guardarArchivoGasto(gastoId, ruta, eventoId);
  return "error" in res ? res.error ?? "No se pudo guardar el archivo." : null;
}
