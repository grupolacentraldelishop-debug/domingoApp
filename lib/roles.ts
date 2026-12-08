// Sin dependencias de servidor: lo usan también los Client Components
export type Rol = "admin" | "vendedora" | "pendiente";

export const ROL_LABEL: Record<Rol, string> = {
  admin: "Admin",
  vendedora: "Vendedora",
  pendiente: "Sin acceso",
};

export function normalizarRol(rol: string | null | undefined): Rol {
  return rol === "admin" || rol === "vendedora" ? rol : "pendiente";
}

export type TipoEspacio = "evento" | "vitrina";

export const TIPO_LABEL: Record<TipoEspacio, string> = {
  evento: "Evento",
  vitrina: "Vitrina",
};
