"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fallo } from "@/lib/registro";
import { z } from "zod";
import { Update } from "@/lib/supabase/types";

const ProductoSchema = z.object({
  descripcion: z.string().min(1, "La descripción es requerida").max(200),
  codigo: z.string().max(50).optional().nullable(),
  pvp: z.number().positive("El PVP debe ser mayor a 0"),
  cantidad: z.number().int().min(0),
  costo_unitario: z.number().min(0, "El costo no puede ser negativo").max(100000).nullable().optional(),
});

export type ProductoFormValues = z.infer<typeof ProductoSchema>;

function revalidateInventario(eventoId: string) {
  revalidatePath(`/eventos/${eventoId}/inventario`);
}

export async function createProducto(
  expositorId: string,
  eventoId: string,
  values: ProductoFormValues
) {
  const supabase = createClient();
  const parsed = ProductoSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos del formulario." };

  // El costo solo aplica a productos propios
  const { error } = await supabase.from("productos").insert({
    ...parsed.data,
    costo_unitario: null,
    expositor_id: expositorId,
  });

  if (error) return fallo("crear producto", error, { eventoId });
  revalidateInventario(eventoId);
  return { success: true };
}

/**
 * Producto propio de Dominga en un espacio. Si Dominga todavía no participa en
 * ese espacio, se suma con comisión 100% (lo ajusta la base).
 */
export async function createProductoPropio(eventoId: string, values: ProductoFormValues) {
  const supabase = createClient();
  const parsed = ProductoSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos del formulario." };

  const { data: dominga, error: errMarca } = await supabase
    .from("marcas")
    .select("id, nombre")
    .eq("es_dominga", true)
    .maybeSingle();
  if (errMarca) return fallo("crear producto propio", errMarca, { eventoId });
  if (!dominga) return { error: "No encontré la ficha de Dominga en Marcas." };

  const { data: existente } = await supabase
    .from("expositores")
    .select("id")
    .eq("evento_id", eventoId)
    .eq("marca_id", dominga.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();

  let expositorId = existente?.id;
  if (!expositorId) {
    const { data: nuevo, error } = await supabase
      .from("expositores")
      .insert({ evento_id: eventoId, nombre: dominga.nombre, marca_id: dominga.id })
      .select("id")
      .single();
    if (error) return fallo("sumar a Dominga al espacio", error, { eventoId });
    expositorId = nuevo.id;
  }

  const { error } = await supabase.from("productos").insert({
    ...parsed.data,
    costo_unitario: parsed.data.costo_unitario ?? null,
    expositor_id: expositorId,
  });
  if (error) return fallo("crear producto propio", error, { eventoId });
  revalidateInventario(eventoId);
  revalidatePath(`/eventos/${eventoId}/expositores`);
  return { success: true };
}

export async function updateProductoField(
  productoId: string,
  eventoId: string,
  field: "descripcion" | "codigo" | "pvp" | "cantidad" | "costo_unitario",
  rawValue: string
) {
  const supabase = createClient();
  let updateData: Update<"productos">;

  if (field === "pvp") {
    const n = parseFloat(rawValue);
    if (isNaN(n) || n <= 0) return { error: "PVP inválido" };
    updateData = { pvp: n };
  } else if (field === "cantidad") {
    const n = parseInt(rawValue, 10);
    if (isNaN(n) || n < 0) return { error: "Cantidad inválida" };
    updateData = { cantidad: n };
  } else if (field === "costo_unitario") {
    const limpio = rawValue.trim().replace(",", ".");
    const n = limpio === "" ? null : parseFloat(limpio);
    if (n !== null && (isNaN(n) || n < 0)) return { error: "Costo inválido" };
    updateData = { costo_unitario: n === null ? null : Math.round(n * 100) / 100 };
  } else if (field === "descripcion") {
    updateData = { descripcion: rawValue.trim() };
  } else {
    updateData = { codigo: rawValue.trim() || null };
  }

  const { error } = await supabase
    .from("productos")
    .update(updateData)
    .eq("id", productoId);

  if (error) return fallo(`editar producto (${field})`, error, { eventoId });
  revalidateInventario(eventoId);
  return { success: true };
}

export async function deleteProducto(productoId: string, eventoId: string) {
  const supabase = createClient();

  const { count } = await supabase
    .from("ventas")
    .select("id", { count: "exact", head: true })
    .eq("producto_id", productoId);

  if (count && count > 0) {
    return {
      error: `Este producto tiene ${count} ${count === 1 ? "venta registrada" : "ventas registradas"} y no puede eliminarse.`,
    };
  }

  const { error } = await supabase.from("productos").delete().eq("id", productoId);
  if (error) return fallo("borrar producto", error, { eventoId });
  revalidateInventario(eventoId);
  return { success: true };
}
