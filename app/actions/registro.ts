"use server";

import { z } from "zod";
import { registrarError } from "@/lib/registro";

const schema = z.object({
  origen: z.string().min(1).max(100),
  mensaje: z.string().min(1).max(2000),
  eventoId: z.string().uuid().optional(),
  ruta: z.string().max(300).optional(),
  detalle: z.record(z.unknown()).optional(),
});

// Errores que solo se ven en el celular (pantalla de error, ventas sin conexión)
export async function reportarError(input: z.input<typeof schema>) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return;
  const { origen, mensaje, eventoId, ruta, detalle } = parsed.data;
  await registrarError(origen, { message: mensaje }, { eventoId, ruta, detalle });
}
