"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fallo } from "@/lib/registro";

const fecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
  .nullable();

const PromocionSchema = z
  .object({
    expositor_id: z.string().uuid("Elige una marca"),
    nombre: z.string().trim().min(1, "Escribe el nombre de la promo").max(80, "El nombre es muy largo"),
    tipo: z.enum(["segundo_descuento", "nxm", "porcentaje", "precio_cantidad"]),
    porcentaje: z.number().gt(0, "El porcentaje debe ser mayor a 0").max(100, "Máximo 100%").nullable(),
    lleva: z.number().int().min(2, "Mínimo 2 unidades").max(20, "Máximo 20 unidades").nullable(),
    paga: z.number().int().min(1, "Debe pagar al menos 1").nullable(),
    precio: z.number().gt(0, "El precio debe ser mayor a 0").nullable(),
    todos_los_productos: z.boolean(),
    combinable: z.boolean(),
    activa: z.boolean(),
    fecha_inicio: fecha,
    fecha_fin: fecha,
    dias_semana: z.array(z.number().int().min(0).max(6)).max(7).nullable(),
    producto_ids: z.array(z.string().uuid()).max(1000),
  })
  .superRefine((v, ctx) => {
    const falta = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    if ((v.tipo === "segundo_descuento" || v.tipo === "porcentaje") && v.porcentaje == null) {
      falta("Indica el porcentaje de descuento");
    }
    if (v.tipo === "nxm") {
      if (v.lleva == null || v.paga == null) falta("Indica cuántas lleva y cuántas paga");
      else if (v.paga >= v.lleva) falta("Debe pagar menos unidades de las que lleva");
    }
    if (v.tipo === "precio_cantidad" && (v.lleva == null || v.precio == null)) {
      falta("Indica la cantidad y el precio del combo");
    }
    if (v.fecha_inicio && v.fecha_fin && v.fecha_fin < v.fecha_inicio) {
      falta("La fecha de fin es anterior a la de inicio");
    }
    if (!v.todos_los_productos && v.producto_ids.length === 0) {
      falta("Elige al menos un producto o marca «Todos los productos»");
    }
  });

export type PromocionFormValues = z.infer<typeof PromocionSchema>;

// Solo se guardan los campos que usa cada tipo, para que la base no quede con
// parámetros sueltos de un tipo anterior
function normalizar(v: PromocionFormValues) {
  const usaPct = v.tipo === "segundo_descuento" || v.tipo === "porcentaje";
  const dias = v.dias_semana && v.dias_semana.length > 0 && v.dias_semana.length < 7
    ? Array.from(new Set(v.dias_semana)).sort((a, b) => a - b)
    : null;
  return {
    expositor_id: v.expositor_id,
    nombre: v.nombre,
    tipo: v.tipo,
    porcentaje: usaPct ? v.porcentaje : null,
    lleva: v.tipo === "nxm" || v.tipo === "precio_cantidad" ? v.lleva : null,
    paga: v.tipo === "nxm" ? v.paga : null,
    precio: v.tipo === "precio_cantidad" ? v.precio : null,
    todos_los_productos: v.todos_los_productos,
    combinable: v.tipo === "porcentaje" ? true : v.combinable,
    activa: v.activa,
    fecha_inicio: v.fecha_inicio,
    fecha_fin: v.fecha_fin,
    dias_semana: dias,
  };
}

function revalidar(eventoId: string) {
  revalidatePath(`/eventos/${eventoId}/promociones`);
  revalidatePath(`/eventos/${eventoId}/inventario`);
  revalidatePath(`/eventos/${eventoId}/ventas`);
}

export async function guardarPromocion(eventoId: string, values: PromocionFormValues, id?: string) {
  const parsed = PromocionSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos de la promo." };
  const datos = normalizar(parsed.data);
  const supabase = createClient();

  // Los productos elegidos tienen que ser de la marca de la promo
  let productoIds: string[] = [];
  if (!datos.todos_los_productos) {
    const { data: productos, error } = await supabase
      .from("productos")
      .select("id")
      .eq("expositor_id", datos.expositor_id)
      .in("id", parsed.data.producto_ids);
    if (error) return fallo("guardar promoción", error, { eventoId });
    productoIds = (productos ?? []).map((p) => p.id);
    if (productoIds.length === 0) return { error: "Elige al menos un producto de esta marca." };
  }

  let promoId = id;
  if (id) {
    const { error } = await supabase.from("promociones").update(datos).eq("id", id);
    if (error) return fallo("editar promoción", error, { eventoId, detalle: { promocionId: id } });
    const { error: errBorrar } = await supabase.from("promocion_productos").delete().eq("promocion_id", id);
    if (errBorrar) return fallo("editar promoción", errBorrar, { eventoId, detalle: { promocionId: id } });
  } else {
    const { data, error } = await supabase.from("promociones").insert(datos).select("id").single();
    if (error || !data) return fallo("crear promoción", error, { eventoId });
    promoId = data.id;
  }

  if (productoIds.length > 0 && promoId) {
    const filas = productoIds.map((producto_id) => ({ promocion_id: promoId as string, producto_id }));
    const { error } = await supabase.from("promocion_productos").insert(filas);
    if (error) return fallo("guardar productos de la promoción", error, { eventoId, detalle: { promocionId: promoId } });
  }

  revalidar(eventoId);
  return { success: true };
}

export async function cambiarEstadoPromocion(id: string, eventoId: string, activa: boolean) {
  const supabase = createClient();
  const { error } = await supabase.from("promociones").update({ activa }).eq("id", id);
  if (error) return fallo("pausar o activar promoción", error, { eventoId, detalle: { promocionId: id } });
  revalidar(eventoId);
  return { success: true };
}

export async function eliminarPromocion(id: string, eventoId: string) {
  const supabase = createClient();
  // Las ventas que ya usaron la promo conservan su nombre y descuento
  const { error } = await supabase.from("promociones").delete().eq("id", id);
  if (error) return fallo("eliminar promoción", error, { eventoId, detalle: { promocionId: id } });
  revalidar(eventoId);
  return { success: true };
}
