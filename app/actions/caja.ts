"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const cierreSchema = z.object({
  eventoId: z.string().uuid(),
  dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fondoInicial: z.number().min(0, "El fondo inicial no puede ser negativo").max(100000),
  efectivoContado: z.number().min(0, "El efectivo contado no puede ser negativo").max(100000),
  nota: z.string().max(500, "La nota es muy larga").optional(),
});

export async function cerrarCaja(input: z.input<typeof cierreSchema>) {
  const parsed = cierreSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Revisa los montos." };
  }
  const { eventoId, dia, fondoInicial, efectivoContado, nota } = parsed.data;

  const supabase = createClient();
  const { error } = await supabase.rpc("cerrar_caja", {
    p_evento_id: eventoId,
    p_dia: dia,
    p_fondo_inicial: fondoInicial,
    p_efectivo_contado: efectivoContado,
    p_nota: nota?.trim() || null,
  });
  if (error) {
    if (error.message.includes("Sin permisos")) {
      return { error: "Tu cuenta no tiene permiso para cerrar caja en este espacio." };
    }
    return { error: "No se pudo guardar el cierre. Revisa tu conexión e intenta otra vez." };
  }
  revalidatePath(`/eventos/${eventoId}/caja`);
  return { success: true };
}
