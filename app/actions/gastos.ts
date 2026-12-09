"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fallo } from "@/lib/registro";

const uuid = z.string().uuid();
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Elige la fecha");
const cuenta = z.enum(["banco", "efectivo"], { errorMap: () => ({ message: "Elige de dónde sale el dinero" }) });
const monto = z
  .number({ invalid_type_error: "Ingresa el monto" })
  .positive("El monto debe ser mayor a 0")
  .max(1000000, "Monto muy grande");

function revalidar(eventoId?: string | null) {
  revalidatePath("/gastos");
  if (eventoId) revalidatePath(`/eventos/${eventoId}/reportes`);
}

const GastoSchema = z
  .object({
    concepto: z.string().trim().min(1, "Escribe la descripción").max(200, "Máximo 200 caracteres"),
    monto,
    fecha,
    categoriaId: uuid.nullable(),
    ambito: z.enum(["general", "evento", "producto"]),
    eventoId: uuid.nullable(),
    productoId: uuid.nullable(),
    nota: z.string().trim().max(300).optional(),
    pagado: z.boolean(),
    cuenta: cuenta.nullable(),
  })
  .refine((v) => v.ambito !== "evento" || v.eventoId, { message: "Elige el evento" })
  .refine((v) => v.ambito !== "producto" || v.productoId, { message: "Elige el producto" })
  .refine((v) => !v.pagado || v.cuenta, { message: "Elige de dónde salió el dinero" });

export type GastoInput = z.input<typeof GastoSchema>;

export async function crearGasto(values: GastoInput) {
  const parsed = GastoSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa el gasto." };
  const v = parsed.data;
  const supabase = createClient();
  const { data, error } = await supabase
    .from("gastos")
    .insert({
      concepto: v.concepto,
      monto: v.monto,
      fecha: v.fecha,
      categoria_id: v.categoriaId,
      evento_id: v.ambito === "evento" ? v.eventoId : null,
      producto_id: v.ambito === "producto" ? v.productoId : null,
      nota: v.nota || null,
    })
    .select("id")
    .single();
  if (error || !data) return fallo("crear gasto", error ?? { message: "sin id" }, { eventoId: v.eventoId ?? undefined });

  if (v.pagado && v.cuenta) {
    const { error: e2 } = await supabase
      .from("gasto_pagos")
      .insert({ gasto_id: data.id, fecha: v.fecha, monto: v.monto, cuenta: v.cuenta });
    if (e2) {
      revalidar(v.eventoId);
      return fallo("registrar pago del gasto nuevo", e2, { detalle: { gastoId: data.id } });
    }
  }
  revalidar(v.eventoId);
  return { success: true, id: data.id };
}

const PagoSchema = z.object({ monto, fecha, cuenta });

export async function pagarGasto(gastoId: string, eventoId: string | null, values: z.input<typeof PagoSchema>) {
  const parsed = PagoSchema.safeParse(values);
  if (!parsed.success || !uuid.safeParse(gastoId).success) {
    return { error: parsed.error?.issues[0]?.message ?? "Revisa el pago." };
  }
  const supabase = createClient();
  const { error } = await supabase.from("gasto_pagos").insert({ gasto_id: gastoId, ...parsed.data });
  if (error) return fallo("pagar gasto", error, { detalle: { gastoId } });
  revalidar(eventoId);
  return { success: true };
}

export async function borrarPagoGasto(pagoId: string, eventoId: string | null) {
  if (!uuid.safeParse(pagoId).success) return { error: "Pago inválido." };
  const supabase = createClient();
  const { error } = await supabase.from("gasto_pagos").delete().eq("id", pagoId);
  if (error) return fallo("borrar pago de gasto", error, { detalle: { pagoId } });
  revalidar(eventoId);
  return { success: true };
}

export async function borrarGasto(id: string, eventoId: string | null) {
  if (!uuid.safeParse(id).success) return { error: "Gasto inválido." };
  const supabase = createClient();
  const { data: g } = await supabase.from("gastos").select("gasto_fijo_id").eq("id", id).maybeSingle();
  // Los fijos se vuelven a generar: para no pagarlos se deja el gasto pendiente o se pausa el fijo
  if (g?.gasto_fijo_id) return { error: "Este gasto es fijo: para dejar de generarlo, pausa el gasto fijo." };
  const { error } = await supabase.from("gastos").delete().eq("id", id);
  if (error) return fallo("borrar gasto", error, { eventoId: eventoId ?? undefined });
  revalidar(eventoId);
  return { success: true };
}

export async function guardarArchivoGasto(id: string, path: string | null, eventoId: string | null) {
  if (!uuid.safeParse(id).success || (path && (path.includes("..") || !path.startsWith(`${id}/`)))) {
    return { error: "Archivo inválido." };
  }
  const supabase = createClient();
  const { error } = await supabase.from("gastos").update({ archivo: path }).eq("id", id);
  if (error) return fallo("guardar archivo de gasto", error, { detalle: { id } });
  revalidar(eventoId);
  return { success: true };
}

export async function urlArchivoGasto(path: string) {
  if (!path || path.includes("..")) return { error: "Archivo inválido." };
  const supabase = createClient();
  const { data, error } = await supabase.storage.from("gastos").createSignedUrl(path, 60 * 10);
  if (error || !data) return fallo("abrir archivo de gasto", error ?? { message: "sin url" }, { detalle: { path } });
  return { url: data.signedUrl };
}

const FijoSchema = z.object({
  nombre: z.string().trim().min(1, "Escribe el nombre").max(80),
  monto,
  diaPago: z.number().int().min(1, "Día entre 1 y 31").max(31, "Día entre 1 y 31"),
  categoriaId: uuid.nullable(),
  desdeMes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Elige el mes de inicio"),
  cuotasTotal: z.number().int().positive("Las cuotas deben ser más de 0").max(600).nullable(),
  activo: z.boolean(),
});

export type GastoFijoInput = z.input<typeof FijoSchema>;

function filaFijo(v: z.output<typeof FijoSchema>) {
  return {
    nombre: v.nombre,
    monto: v.monto,
    dia_pago: v.diaPago,
    categoria_id: v.categoriaId,
    desde_mes: v.desdeMes,
    cuotas_total: v.cuotasTotal,
    activo: v.activo,
  };
}

export async function guardarGastoFijo(id: string | null, values: GastoFijoInput) {
  const parsed = FijoSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa el gasto fijo." };
  const supabase = createClient();
  const { error } = id
    ? await supabase.from("gastos_fijos").update(filaFijo(parsed.data)).eq("id", id)
    : await supabase.from("gastos_fijos").insert(filaFijo(parsed.data));
  if (error) return fallo("guardar gasto fijo", error, { detalle: { id } });
  // Si el nuevo fijo ya debía generarse este mes, aparece de una vez
  await supabase.rpc("generar_gastos_fijos");
  revalidar();
  return { success: true };
}

export async function crearCategoria(nombre: string) {
  const n = nombre.trim();
  if (n.length < 1 || n.length > 60) return { error: "Escribe el nombre de la categoría (máximo 60 caracteres)." };
  const supabase = createClient();
  const { data, error } = await supabase.from("categorias_gasto").insert({ nombre: n }).select("id").single();
  if (error?.code === "23505") return { error: "Ya existe una categoría con ese nombre." };
  if (error || !data) return fallo("crear categoría de gasto", error ?? { message: "sin id" });
  revalidar();
  return { success: true, id: data.id };
}

export async function actualizarCategoria(id: string, values: { nombre?: string; activa?: boolean }) {
  if (!uuid.safeParse(id).success) return { error: "Categoría inválida." };
  const cambios: { nombre?: string; activa?: boolean } = {};
  if (values.nombre !== undefined) {
    const n = values.nombre.trim();
    if (n.length < 1 || n.length > 60) return { error: "Escribe el nombre de la categoría (máximo 60 caracteres)." };
    cambios.nombre = n;
  }
  if (values.activa !== undefined) cambios.activa = values.activa;
  const supabase = createClient();
  const { error } = await supabase.from("categorias_gasto").update(cambios).eq("id", id);
  if (error?.code === "23505") return { error: "Ya existe una categoría con ese nombre." };
  if (error) return fallo("actualizar categoría de gasto", error, { detalle: { id } });
  revalidar();
  return { success: true };
}
