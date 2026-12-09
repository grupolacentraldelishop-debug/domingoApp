import type { Tables } from "@/lib/supabase/types";
import type { createClient } from "@/lib/supabase/server";

export type VentaBoleta = Pick<
  Tables<"ventas">,
  | "id"
  | "descripcion"
  | "cantidad"
  | "pvp_unitario"
  | "pvp"
  | "margen_marca"
  | "margen_dominga"
  | "expositor_id"
  | "descuento"
  | "promocion_nombre"
>;

export type BoletaConDetalle = Tables<"boletas"> & {
  profile_nombre: string | null;
  anulada_por_nombre: string | null;
  verificada_por_nombre: string | null;
  ventas: VentaBoleta[];
};

// boletas tiene dos relaciones con profiles, así que cada embed tiene que nombrar su FK
export const BOLETA_SELECT =
  "*, registrador:profiles!boletas_registrado_por_fkey(nombre), anulador:profiles!boletas_anulada_por_fkey(nombre), verificador:profiles!boletas_verificada_por_fkey(nombre), ventas(id, descripcion, cantidad, pvp_unitario, pvp, margen_marca, margen_dominga, expositor_id, descuento, promocion_nombre)";

type BoletaRaw = Tables<"boletas"> & {
  registrador: { nombre: string } | null;
  anulador: { nombre: string } | null;
  verificador: { nombre: string } | null;
  ventas: VentaBoleta[];
};

export function mapBoletas(rows: unknown[] | null): BoletaConDetalle[] {
  return ((rows ?? []) as BoletaRaw[]).map(({ registrador, anulador, verificador, ...rest }) => ({
    ...rest,
    profile_nombre: registrador?.nombre ?? null,
    anulada_por_nombre: anulador?.nombre ?? null,
    verificada_por_nombre: verificador?.nombre ?? null,
  }));
}

// Marcas cuyos productos se pueden vender en este espacio. En un Evento también
// entran las de la Vitrina (inventario separado), marcadas con "· Vitrina".
export async function expositoresDeVenta(supabase: ReturnType<typeof createClient>, eventoId: string) {
  const { data: espacio } = await supabase.from("eventos").select("tipo").eq("id", eventoId).single();

  const [{ data: propias }, { data: deVitrina }] = await Promise.all([
    supabase.from("expositores").select("id, nombre").eq("evento_id", eventoId),
    espacio?.tipo === "evento"
      ? supabase.from("expositores").select("id, nombre, eventos!inner(tipo)").eq("eventos.tipo", "vitrina")
      : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
  ]);

  return {
    esEvento: espacio?.tipo === "evento",
    marcas: [
      ...(propias ?? []).map((e) => ({ id: e.id, nombre: e.nombre, nombreBase: e.nombre, deVitrina: false })),
      ...(deVitrina ?? []).map((e) => ({
        id: e.id,
        nombre: `${e.nombre} · Vitrina`,
        nombreBase: e.nombre,
        deVitrina: true,
      })),
    ],
  };
}

export const MOTIVOS_ANULACION = [
  "Error al registrar",
  "Venta duplicada",
  "El cliente devolvió el producto",
  "El pago no se concretó",
] as const;
