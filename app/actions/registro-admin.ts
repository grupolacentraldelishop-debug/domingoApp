"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getPerfil } from "@/lib/perfil";

export async function limpiarRegistroAntiguo() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") return { error: "Solo una admin puede limpiar el registro." };
  const supabase = createClient();
  const limite = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase.from("registro_errores").delete().lt("created_at", limite);
  if (error) return { error: "No se pudo limpiar el registro. Intenta de nuevo." };
  revalidatePath("/equipo/registro");
  return {};
}
