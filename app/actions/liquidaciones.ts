"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fallo } from "@/lib/registro";

const uuid = z.string().uuid();

function revalidar(eventoId?: string, liquidacionId?: string) {
  if (eventoId) {
    revalidatePath(`/eventos/${eventoId}/cortes`);
    revalidatePath(`/eventos/${eventoId}/reportes`);
  }
  if (liquidacionId) revalidatePath(`/liquidaciones/${liquidacionId}`);
  revalidatePath("/marcas", "layout");
}

export async function cerrarEvento(eventoId: string) {
  if (!uuid.safeParse(eventoId).success) return { error: "Evento inválido." };
  const supabase = createClient();
  const { data, error } = await supabase.rpc("cerrar_evento", { p_evento_id: eventoId });
  if (error) return fallo("cerrar evento", error, { eventoId });
  revalidar(eventoId);
  revalidatePath(`/eventos/${eventoId}`);
  revalidatePath("/eventos");
  return { success: true, cortes: data ?? 0 };
}

export async function cerrarMesVitrina(eventoId: string, mes: string) {
  if (!uuid.safeParse(eventoId).success || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
    return { error: "Elige el mes a cerrar." };
  }
  const supabase = createClient();
  const { data, error } = await supabase.rpc("cerrar_mes_vitrina", { p_evento_id: eventoId, p_mes: mes });
  if (error) return fallo("cerrar mes de vitrina", error, { eventoId, detalle: { mes } });
  revalidar(eventoId);
  return { success: true, cortes: data ?? 0 };
}

export async function deshacerCorte(liquidacionId: string, eventoId: string) {
  if (!uuid.safeParse(liquidacionId).success) return { error: "Liquidación inválida." };
  const supabase = createClient();
  const { error } = await supabase.rpc("deshacer_corte", { p_liquidacion_id: liquidacionId });
  if (error) return fallo("deshacer corte", error, { eventoId, detalle: { liquidacionId } });
  revalidar(eventoId);
  return { success: true };
}

const AjusteSchema = z.object({
  monto: z
    .number({ invalid_type_error: "Ingresa el monto" })
    .refine((n) => n !== 0, "El monto no puede ser cero")
    .refine((n) => Math.abs(n) <= 100000, "Monto muy grande"),
  motivo: z.string().trim().min(3, "Escribe el motivo").max(300, "Máximo 300 caracteres"),
});

export async function agregarAjuste(liquidacionId: string, eventoId: string, values: z.input<typeof AjusteSchema>) {
  const parsed = AjusteSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa el ajuste." };
  const supabase = createClient();
  const { data, error } = await supabase.rpc("agregar_ajuste", {
    p_liquidacion_id: liquidacionId,
    p_monto: parsed.data.monto,
    p_motivo: parsed.data.motivo,
  });
  if (error) return fallo("agregar ajuste", error, { eventoId, detalle: { liquidacionId } });
  revalidar(eventoId, liquidacionId);
  return { success: true, aplicado: data === "aplicado" };
}

const CargoSchema = z.object({
  concepto: z.enum(["stand", "fee", "envio", "otro"]),
  descripcion: z.string().trim().min(1, "Escribe el concepto").max(120),
  monto: z.number({ invalid_type_error: "Ingresa el monto" }).positive("El monto debe ser mayor a 0").max(100000),
});

export async function agregarCargo(liquidacionId: string, eventoId: string, values: z.input<typeof CargoSchema>) {
  const parsed = CargoSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa el descuento." };
  const supabase = createClient();
  const { error } = await supabase
    .from("liquidacion_cargos")
    .insert({ liquidacion_id: liquidacionId, ...parsed.data, monto: Math.round(parsed.data.monto * 100) / 100 });
  if (error) return fallo("agregar cargo", error, { eventoId, detalle: { liquidacionId } });
  revalidar(eventoId, liquidacionId);
  return { success: true };
}

export async function quitarCargo(cargoId: string, liquidacionId: string, eventoId: string) {
  const supabase = createClient();
  const { error } = await supabase.from("liquidacion_cargos").delete().eq("id", cargoId);
  if (error) return fallo("quitar cargo", error, { eventoId, detalle: { liquidacionId, cargoId } });
  revalidar(eventoId, liquidacionId);
  return { success: true };
}

const FacturaSchema = z.object({
  estado: z.enum(["pendiente", "recibida", "no_aplica"]),
  numero: z.string().trim().max(50, "Número muy largo").optional(),
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  archivo: z.string().max(300).nullable().optional(),
});

export async function guardarFactura(liquidacionId: string, eventoId: string, values: z.input<typeof FacturaSchema>) {
  const parsed = FacturaSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos de la factura." };
  const { estado, numero, fecha, archivo } = parsed.data;
  const supabase = createClient();
  const { error } = await supabase
    .from("liquidaciones")
    .update({
      factura_estado: estado,
      factura_numero: estado === "recibida" ? numero || null : null,
      factura_fecha: estado === "recibida" ? fecha || null : null,
      ...(archivo !== undefined ? { factura_archivo: archivo } : {}),
    })
    .eq("id", liquidacionId);
  if (error) return fallo("guardar factura", error, { eventoId, detalle: { liquidacionId } });
  revalidar(eventoId, liquidacionId);
  return { success: true };
}

export async function cambiarEstadoPago(liquidacionId: string, eventoId: string, estado: "pendiente" | "acumulado") {
  if (estado !== "pendiente" && estado !== "acumulado") return { error: "Estado inválido." };
  const supabase = createClient();
  const { error } = await supabase.from("liquidaciones").update({ pago_estado: estado }).eq("id", liquidacionId);
  if (error) return fallo("cambiar estado de pago", error, { eventoId, detalle: { liquidacionId, estado } });
  revalidar(eventoId, liquidacionId);
  return { success: true };
}

export async function urlFactura(path: string) {
  if (!path || path.includes("..")) return { error: "Archivo inválido." };
  const supabase = createClient();
  const { data, error } = await supabase.storage.from("facturas").createSignedUrl(path, 60 * 10);
  if (error || !data) return fallo("abrir factura", error ?? { message: "sin url" }, { detalle: { path } });
  return { url: data.signedUrl };
}
