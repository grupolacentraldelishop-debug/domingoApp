"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fallo } from "@/lib/registro";

const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres`)
    .transform((v) => (v === "" ? null : v))
    .nullable();

const MarcaSchema = z.object({
  nombre: z.string().trim().min(1, "Escribe el nombre de la marca").max(100, "El nombre es muy largo"),
  contacto: opcional(100),
  telefono: opcional(30),
  email: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v === "" || z.string().email().safeParse(v).success, "El correo no es válido")
    .transform((v) => (v === "" ? null : v))
    .nullable(),
  ruc: opcional(20),
  datos_bancarios: opcional(300),
  tiene_iva: z.boolean(),
  comision_dominga: z.number({ invalid_type_error: "Ingresa un número" }).min(0).max(100),
  notas: opcional(500),
});

export type MarcaFormValues = z.input<typeof MarcaSchema>;

export async function actualizarMarca(id: string, values: MarcaFormValues) {
  const parsed = MarcaSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos de la marca." };
  const supabase = createClient();
  const { error } = await supabase.from("marcas").update(parsed.data).eq("id", id);
  if (error) {
    if (error.code === "23505") return { error: "Ya existe otra ficha con ese nombre. Puedes unirlas." };
    return fallo("editar marca", error, { detalle: { marcaId: id } });
  }
  revalidatePath("/marcas");
  revalidatePath(`/marcas/${id}`);
  return { success: true };
}

/** La ficha origen se une a la destino (sus participaciones pasan a la destino) */
export async function unirMarcas(origenId: string, destinoId: string) {
  if (!z.string().uuid().safeParse(origenId).success || !z.string().uuid().safeParse(destinoId).success) {
    return { error: "Elige las dos marcas." };
  }
  const supabase = createClient();
  const { error } = await supabase.rpc("unir_marcas", { p_origen: origenId, p_destino: destinoId });
  if (error) {
    if (error.message.includes("distintas")) return { error: "Elige dos marcas distintas." };
    return fallo("unir marcas", error, { detalle: { origenId, destinoId } });
  }
  revalidatePath("/marcas");
  revalidatePath(`/marcas/${destinoId}`);
  return { success: true };
}
