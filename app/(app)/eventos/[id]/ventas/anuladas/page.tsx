import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { BoletasHistory } from "@/components/ventas/BoletasHistory";
import { BOLETA_SELECT, expositoresDeVenta, mapBoletas } from "@/lib/boletas";
import { formatMoney } from "@/lib/utils";

export default async function VentasAnuladasPage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const [{ marcas: expositores }, { data, error }] = await Promise.all([
    expositoresDeVenta(supabase, params.id),
    supabase
      .from("boletas")
      .select(BOLETA_SELECT)
      .eq("evento_id", params.id)
      .eq("estado", "anulada")
      .order("anulada_at", { ascending: false, nullsFirst: false }),
  ]);

  const expositorMap = new Map(expositores.map((e) => [e.id, e.nombre]));
  const anuladas = mapBoletas(data);
  const montoAnulado = anuladas.reduce((s, b) => s + b.total_pvp, 0);
  const unidades = anuladas.reduce((s, b) => s + b.ventas.reduce((n, v) => n + v.cantidad, 0), 0);

  return (
    <main className="max-w-2xl mx-auto px-4 py-6">
      <Link
        href={`/eventos/${params.id}/ventas`}
        className="inline-flex items-center gap-1 min-h-touch -ml-1 text-sm font-medium text-rose-700 hover:underline"
      >
        <ChevronLeft className="w-4 h-4" aria-hidden />
        Volver a Ventas
      </Link>

      <div className="mt-2 mb-5">
        <h1 className="text-2xl">Ventas anuladas</h1>
        <p className="text-sm text-ink-muted mt-0.5">
          No cuentan en reportes ni liquidaciones. Su stock ya volvió al inventario.
        </p>
      </div>

      {error ? (
        <p className="alert-error" role="alert">
          No se pudieron cargar las ventas anuladas. Recarga la página.
        </p>
      ) : (
        <>
          {anuladas.length > 0 && (
            <dl className="grid grid-cols-3 gap-2 mb-5 text-center">
              <Resumen label="Boletas" value={String(anuladas.length)} />
              <Resumen label="Unidades devueltas" value={String(unidades)} />
              <Resumen label="Monto anulado" value={formatMoney(montoAnulado)} />
            </dl>
          )}
          <BoletasHistory
            boletas={anuladas}
            expositorMap={expositorMap}
            eventoId={params.id}
            emptyMessage="No hay ventas anuladas en este espacio."
          />
        </>
      )}
    </main>
  );
}

function Resumen({ label, value }: { label: string; value: string }) {
  return (
    <div className="card py-3 px-1">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
