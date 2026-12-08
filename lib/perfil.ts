import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { normalizarRol, type Rol } from "@/lib/roles";

export type { Rol } from "@/lib/roles";

export type Perfil = {
  id: string;
  nombre: string;
  email: string;
  rol: Rol;
};

// cache(): una sola consulta por request aunque la pidan el layout, el header y la página
export const getPerfil = cache(async (): Promise<Perfil | null> => {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, nombre, email, rol")
    .eq("id", user.id)
    .maybeSingle();
  if (!data) {
    return { id: user.id, nombre: user.email ?? "Usuario", email: user.email ?? "", rol: "pendiente" };
  }
  return { ...data, rol: normalizarRol(data.rol) };
});
