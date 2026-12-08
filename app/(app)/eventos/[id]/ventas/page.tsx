import { createClient } from "@/lib/supabase/server";
import { BoletaBuilder } from "@/components/ventas/BoletaBuilder";
import { BoletasHistory } from "@/components/ventas/BoletasHistory";
import { Tables } from "@/lib/supabase/types";

export default async function VentasPage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const { data: espacio } = await supabase
    .from("eventos")
    .select("tipo")
    .eq("id", params.id)
    .single();

  // En un Evento también se venden productos de la Vitrina (inventario separado);
  // se marcan con "· Vitrina" para que se sepa de dónde sale el stock.
  const [{ data: propias }, { data: deVitrina }] = await Promise.all([
    supabase.from("expositores").select("id, nombre").eq("evento_id", params.id),
    espacio?.tipo === "evento"
      ? supabase
          .from("expositores")
          .select("id, nombre, eventos!inner(tipo)")
          .eq("eventos.tipo", "vitrina")
      : Promise.resolve({ data: [] as { id: string; nombre: string }[] }),
  ]);

  const expositores = [
    ...(propias ?? []),
    ...(deVitrina ?? []).map((e) => ({ id: e.id, nombre: `${e.nombre} · Vitrina` })),
  ];
  const expositorMap = new Map(expositores.map((e) => [e.id, e.nombre]));
  const expositorIds = expositores.map((e) => e.id);

  const [productosResult, boletasResult] = await Promise.all([
    expositorIds.length
      ? supabase.from("productos").select("*").in("expositor_id", expositorIds).order("descripcion")
      : Promise.resolve({ data: [] as Tables<"productos">[] }),
    supabase
      .from("boletas")
      .select("*, profiles!boletas_registrado_por_fkey(nombre), ventas(id, descripcion, cantidad, pvp_unitario, pvp, margen_marca, margen_dominga, expositor_id)")
      .eq("evento_id", params.id)
      .order("fecha", { ascending: false })
      .limit(30),
  ]);

  const productosConExpositor = (productosResult.data ?? []).map((p) => ({
    ...p,
    expositor_nombre: expositorMap.get(p.expositor_id) ?? "Desconocida",
  }));

  const boletas = (boletasResult.data ?? []).map((b) => {
    const { profiles, ...rest } = b as typeof b & {
      profiles: { nombre: string } | null;
      ventas: Array<{
        id: string;
        descripcion: string;
        cantidad: number;
        pvp_unitario: number;
        pvp: number;
        margen_marca: number;
        margen_dominga: number;
        expositor_id: string;
      }>;
    };
    return { ...rest, profile_nombre: profiles?.nombre ?? null };
  });

  return (
    <main className="max-w-2xl mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-2xl">Ventas</h1>
        <p className="text-sm text-ink-muted mt-0.5">Registra ventas y emite boletas.</p>
      </div>

      <BoletaBuilder eventoId={params.id} productos={productosConExpositor} />

      <div className="mt-8">
        <h2 className="text-lg mb-3">Boletas recientes</h2>
        <BoletasHistory boletas={boletas} expositorMap={expositorMap} eventoId={params.id} />
      </div>
    </main>
  );
}
