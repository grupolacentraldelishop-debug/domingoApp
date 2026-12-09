import Link from "next/link";
import { Ban, ChevronRight, ListFilter } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { BoletaBuilder } from "@/components/ventas/BoletaBuilder";
import { BoletasHistory } from "@/components/ventas/BoletasHistory";
import { Tables } from "@/lib/supabase/types";
import { BOLETA_SELECT, expositoresDeVenta, mapBoletas } from "@/lib/boletas";
import { cargarPromos } from "@/lib/promociones";

export default async function VentasPage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const { esEvento, marcas: expositores } = await expositoresDeVenta(supabase, params.id);
  const expositorMap = new Map(expositores.map((e) => [e.id, e.nombre]));
  const expositorInfo = new Map(expositores.map((e) => [e.id, e]));
  const expositorIds = expositores.map((e) => e.id);

  const [productosResult, boletasResult, anuladasResult, promos] = await Promise.all([
    expositorIds.length
      ? supabase.from("productos").select("*").in("expositor_id", expositorIds).order("descripcion")
      : Promise.resolve({ data: [] as Tables<"productos">[] }),
    supabase
      .from("boletas")
      .select(BOLETA_SELECT)
      .eq("evento_id", params.id)
      .order("fecha", { ascending: false })
      .limit(30),
    supabase
      .from("boletas")
      .select("id", { count: "exact", head: true })
      .eq("evento_id", params.id)
      .eq("estado", "anulada"),
    cargarPromos(supabase, expositorIds),
  ]);

  // En un pop-up se mezclan productos propios del evento y de la Vitrina: cada uno
  // lleva su origen para mostrarlo al vender
  const productosConExpositor = (productosResult.data ?? []).map((p) => {
    const info = expositorInfo.get(p.expositor_id);
    return {
      ...p,
      expositor_nombre: info?.nombreBase ?? "Desconocida",
      origen: esEvento ? (info?.deVitrina ? ("vitrina" as const) : ("popup" as const)) : null,
    };
  });

  const boletas = mapBoletas(boletasResult.data);
  const totalAnuladas = anuladasResult.count ?? 0;

  return (
    <main className="max-w-2xl mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-2xl">Ventas</h1>
        <p className="text-sm text-ink-muted mt-0.5">Registra ventas y emite boletas.</p>
      </div>

      <BoletaBuilder
        eventoId={params.id}
        productos={productosConExpositor}
        promos={promos.filter((p) => p.activa)}
      />

      <div className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-lg">Boletas recientes</h2>
          <div className="flex flex-wrap gap-x-4">
            <Link
              href={`/eventos/${params.id}/ventas/historial`}
              className="inline-flex items-center gap-1.5 min-h-touch text-sm font-medium text-peri-700 hover:underline"
            >
              <ListFilter className="w-4 h-4" aria-hidden />
              Historial y filtros
              <ChevronRight className="w-4 h-4" aria-hidden />
            </Link>
            <Link
              href={`/eventos/${params.id}/ventas/anuladas`}
              className="inline-flex items-center gap-1.5 min-h-touch text-sm font-medium text-peri-700 hover:underline"
            >
              <Ban className="w-4 h-4" aria-hidden />
              Anuladas ({totalAnuladas})
              <ChevronRight className="w-4 h-4" aria-hidden />
            </Link>
          </div>
        </div>
        <BoletasHistory boletas={boletas} expositorMap={expositorMap} eventoId={params.id} />
      </div>
    </main>
  );
}
