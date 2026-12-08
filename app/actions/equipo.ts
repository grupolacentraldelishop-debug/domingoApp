"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { registrarError } from "@/lib/registro";
import { getPerfil } from "@/lib/perfil";

const cambioRolSchema = z.object({
  profileId: z.string().uuid(),
  rol: z.enum(["admin", "vendedora", "pendiente"]),
});

export async function cambiarRol(profileId: string, rol: string): Promise<{ error?: string }> {
  const parsed = cambioRolSchema.safeParse({ profileId, rol });
  if (!parsed.success) return { error: "Datos inválidos" };

  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") return { error: "Solo una admin puede cambiar el acceso" };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ rol: parsed.data.rol })
    .eq("id", parsed.data.profileId)
    .select("id");

  // El trigger proteger_rol de la base valida "al menos un admin"
  if (error) {
    if (!error.message.includes("al menos un admin")) await registrarError("cambiar rol", error);
    return {
      error: error.message.includes("al menos un admin")
        ? "Debe quedar al menos una admin en el equipo."
        : "No se pudo cambiar el acceso. Intenta de nuevo.",
    };
  }
  if (!data || data.length === 0) return { error: "No se encontró la cuenta." };

  revalidatePath("/equipo");
  return {};
}
