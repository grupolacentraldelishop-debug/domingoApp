"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fallo } from "@/lib/registro";

const PagoSchema = z
  .object({
    marcaId: z.string().uuid(),
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha del pago"),
    monto: z.number({ invalid_type_error: "Ingresa el monto" }).positive("El monto debe ser mayor a 0").max(1000000),
    metodo: z.enum(["transferencia", "efectivo"], { errorMap: () => ({ message: "Elige el método" }) }),
    comprobante: z.string().trim().max(60, "Máximo 60 caracteres").optional(),
    nota: z.string().trim().max(500, "Máximo 500 caracteres").optional(),
    aplicaciones: z
      .array(z.object({ liquidacionId: z.string().uuid(), monto: z.number().nonnegative() }))
      .min(1, "Elige qué liquidaciones cubre el pago"),
  })
  .refine(
    (v) => Math.round(v.aplicaciones.reduce((s, a) => s + a.monto, 0) * 100) === Math.round(v.monto * 100),
    { message: "El reparto no suma el monto del pago" }
  );

function revalidar(marcaId: string, liquidaciones: string[]) {
  revalidatePath(`/marcas/${marcaId}`);
  revalidatePath("/marcas");
  for (const id of liquidaciones) revalidatePath(`/liquidaciones/${id}`);
  revalidatePath("/eventos/[id]/cortes", "page");
}

export async function registrarPagoMarca(values: z.input<typeof PagoSchema>) {
  const parsed = PagoSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa el pago." };
  const v = parsed.data;
  const aplicaciones = v.aplicaciones.filter((a) => a.monto > 0);
  const supabase = createClient();
  const { data, error } = await supabase.rpc("registrar_pago_marca", {
    p_marca_id: v.marcaId,
    p_fecha: v.fecha,
    p_monto: v.monto,
    p_metodo: v.metodo,
    p_comprobante: v.comprobante ?? "",
    p_nota: v.nota ?? "",
    p_aplicaciones: aplicaciones.map((a) => ({ liquidacion_id: a.liquidacionId, monto: a.monto })),
  });
  if (error) return fallo("registrar pago a marca", error, { detalle: { marcaId: v.marcaId, monto: v.monto } });
  revalidar(v.marcaId, aplicaciones.map((a) => a.liquidacionId));
  return { success: true, id: data };
}

export async function anularPagoMarca(pagoId: string, marcaId: string, motivo: string) {
  if (!z.string().uuid().safeParse(pagoId).success) return { error: "Pago inválido." };
  const m = motivo.trim();
  if (m.length < 3) return { error: "Escribe el motivo de la anulación" };
  const supabase = createClient();
  const { data: apl } = await supabase.from("pago_aplicaciones").select("liquidacion_id").eq("pago_id", pagoId);
  const { error } = await supabase.rpc("anular_pago_marca", { p_pago_id: pagoId, p_motivo: m.slice(0, 300) });
  if (error) return fallo("anular pago a marca", error, { detalle: { pagoId } });
  revalidar(marcaId, (apl ?? []).map((a) => a.liquidacion_id));
  return { success: true };
}
