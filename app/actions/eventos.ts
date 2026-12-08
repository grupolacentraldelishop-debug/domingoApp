"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { registrarError } from "@/lib/registro";

const eventoSchema = z.object({
  tipo: z.enum(["evento", "vitrina"]),
  nombre: z.string().min(1, "Nombre requerido").max(120),
  fecha_inicio: z.string().min(1, "Fecha requerida"),
  fecha_fin: z.string().optional().or(z.literal("")),
  lugar: z.string().max(200).optional().or(z.literal("")),
  descripcion: z.string().max(500).optional().or(z.literal("")),
});

export type EventoFormState = {
  error?: string;
  fieldErrors?: Partial<Record<keyof z.infer<typeof eventoSchema>, string>>;
};

export async function createEvento(
  _prev: EventoFormState,
  formData: FormData
): Promise<EventoFormState> {
  const parsed = eventoSchema.safeParse({
    tipo: formData.get("tipo") ?? "evento",
    nombre: formData.get("nombre"),
    fecha_inicio: formData.get("fecha_inicio"),
    fecha_fin: formData.get("fecha_fin") ?? "",
    lugar: formData.get("lugar"),
    descripcion: formData.get("descripcion"),
  });

  if (!parsed.success) {
    const fieldErrors: EventoFormState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const k = issue.path[0] as keyof z.infer<typeof eventoSchema>;
      fieldErrors[k] = issue.message;
    }
    return { fieldErrors };
  }

  const esVitrina = parsed.data.tipo === "vitrina";
  const fechaFin = esVitrina ? null : parsed.data.fecha_fin || null;
  if (!esVitrina && !fechaFin) {
    return { fieldErrors: { fecha_fin: "Fecha requerida" } };
  }
  if (fechaFin && fechaFin < parsed.data.fecha_inicio) {
    return { fieldErrors: { fecha_fin: "Fecha fin no puede ser antes que inicio" } };
  }

  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "No autenticado" };

  const { data, error } = await supabase
    .from("eventos")
    .insert({
      owner_id: user.id,
      tipo: parsed.data.tipo,
      nombre: parsed.data.nombre,
      fecha_inicio: parsed.data.fecha_inicio,
      fecha_fin: fechaFin,
      lugar: parsed.data.lugar || null,
      descripcion: parsed.data.descripcion || null,
    })
    .select("id")
    .single();

  if (error) {
    if (error.code !== "42501") await registrarError("crear espacio", error);
    return {
      error: error.code === "42501"
        ? "Solo una admin puede crear espacios de venta."
        : "No se pudo crear el espacio. Intenta de nuevo.",
    };
  }

  revalidatePath("/eventos");
  redirect(`/eventos/${data.id}`);
}
