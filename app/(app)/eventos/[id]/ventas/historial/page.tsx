import Link from "next/link";
import { ChevronLeft, SlidersHorizontal } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { BoletasHistory } from "@/components/ventas/BoletasHistory";
import { ExportVentasExcel } from "@/components/ventas/ExportVentasExcel";
import { BOLETA_SELECT, expositoresDeVenta, mapBoletas } from "@/lib/boletas";
import { METODOS, METODO_LABEL, diaLocal, etiquetaDia } from "@/lib/caja";
import { formatMoney } from "@/lib/utils";

const MAX_EN_PANTALLA = 100;

type Filtros = {
  dia?: string;
  metodo?: string;
  vendedora?: string;
  marca?: string;
  estado?: string;
  verificacion?: string;
  q?: string;
};

// Ecuador está en UTC-5 todo el año (sin horario de verano)
function rangoDia(dia: string) {
  const inicio = new Date(`${dia}T05:00:00Z`);
  const fin = new Date(inicio.getTime() + 24 * 60 * 60 * 1000);
  return { inicio: inicio.toISOString(), fin: fin.toISOString() };
}

export default async function HistorialVentasPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: Filtros;
}) {
  const supabase = createClient();
  const f = searchParams;
  const dia = f.dia && /^\d{4}-\d{2}-\d{2}$/.test(f.dia) ? f.dia : "";
  const metodo = METODOS.includes(f.metodo as (typeof METODOS)[number]) ? f.metodo! : "";
  const estado = f.estado === "activa" || f.estado === "anulada" ? f.estado : "";
  const verificacion = f.verificacion === "pendiente" || f.verificacion === "verificada" ? f.verificacion : "";
  const q = (f.q ?? "").trim().replace(/^#/, "").toUpperCase();
  const vendedora = /^[0-9a-f-]{36}$/i.test(f.vendedora ?? "") ? f.vendedora! : "";

  let query = supabase
    .from("boletas")
    .select(BOLETA_SELECT)
    .eq("evento_id", params.id)
    .order("fecha", { ascending: false });
  if (dia) {
    const r = rangoDia(dia);
    query = query.gte("fecha", r.inicio).lt("fecha", r.fin);
  }
  if (metodo) query = query.eq("metodo_pago", metodo);
  if (estado) query = query.eq("estado", estado);
  if (vendedora) query = query.eq("registrado_por", vendedora);
  if (verificacion) {
    query = query.eq("metodo_pago", "transferencia").eq("estado", "activa");
    query = query.filter("verificada_at", verificacion === "pendiente" ? "is" : "not.is", null);
  }

  const [{ data, error }, { marcas: expositores }, { data: equipo }, { data: espacio }, { data: fechas }] =
    await Promise.all([
      query,
      expositoresDeVenta(supabase, params.id),
      supabase.from("profiles").select("id, nombre").in("rol", ["admin", "vendedora"]).order("nombre"),
      supabase.from("eventos").select("nombre").eq("id", params.id).single(),
      supabase.from("boletas").select("fecha").eq("evento_id", params.id),
    ]);

  const marcas = Object.fromEntries(expositores.map((e) => [e.id, e.nombre]));
  const expositorMap = new Map(expositores.map((e) => [e.id, e.nombre]));
  const dias = [...new Set((fechas ?? []).map((b) => diaLocal(b.fecha)))].sort().reverse();

  // Marca y número de boleta se filtran aquí: dependen de las líneas y del final del id
  const boletas = mapBoletas(data).filter(
    (b) =>
      (!f.marca || b.ventas.some((v) => v.expositor_id === f.marca)) &&
      (!q || b.id.slice(-6).toUpperCase().includes(q))
  );

  const activas = boletas.filter((b) => b.estado === "activa");
  const total = activas.reduce((s, b) => s + b.total_pvp, 0);
  const hayFiltros = Boolean(dia || metodo || estado || verificacion || vendedora || f.marca || q);

  return (
    <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
      <div>
        <Link
          href={`/eventos/${params.id}/ventas`}
          className="inline-flex items-center gap-1 min-h-touch -ml-1 text-sm font-medium text-rose-700 hover:underline"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden />
          Volver a Ventas
        </Link>
        <h1 className="text-2xl mt-1">Historial de ventas</h1>
        <p className="text-sm text-ink-muted mt-0.5">Filtra las boletas y descárgalas en Excel.</p>
      </div>

      <details className="card" open={hayFiltros || undefined}>
        <summary className="flex items-center gap-2 min-h-touch cursor-pointer font-medium">
          <SlidersHorizontal className="w-4 h-4" aria-hidden />
          Filtros{hayFiltros && <span className="text-sm font-normal text-rose-700">(activos)</span>}
        </summary>
        <form method="get" className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
          <Campo id="f-dia" label="Día">
            <select id="f-dia" name="dia" defaultValue={dia} className="input">
              <option value="">Todos los días</option>
              {dias.map((d) => (
                <option key={d} value={d}>
                  {etiquetaDia(d, { largo: true })}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="f-metodo" label="Método de pago">
            <select id="f-metodo" name="metodo" defaultValue={metodo} className="input">
              <option value="">Todos</option>
              {METODOS.map((m) => (
                <option key={m} value={m}>
                  {METODO_LABEL[m]}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="f-vendedora" label="Vendedora">
            <select id="f-vendedora" name="vendedora" defaultValue={vendedora} className="input">
              <option value="">Todas</option>
              {(equipo ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="f-marca" label="Marca">
            <select id="f-marca" name="marca" defaultValue={f.marca ?? ""} className="input">
              <option value="">Todas</option>
              {expositores.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="f-estado" label="Estado">
            <select id="f-estado" name="estado" defaultValue={estado} className="input">
              <option value="">Activas y anuladas</option>
              <option value="activa">Solo activas</option>
              <option value="anulada">Solo anuladas</option>
            </select>
          </Campo>
          <Campo id="f-verificacion" label="Transferencias">
            <select id="f-verificacion" name="verificacion" defaultValue={verificacion} className="input">
              <option value="">Sin filtrar</option>
              <option value="pendiente">Por verificar</option>
              <option value="verificada">Verificadas</option>
            </select>
          </Campo>
          <Campo id="f-q" label="N.º de boleta">
            <input id="f-q" name="q" defaultValue={f.q ?? ""} placeholder="Ej. 0ABC12" className="input" autoComplete="off" />
          </Campo>
          <div className="flex items-end gap-2">
            <button type="submit" className="btn-primary flex-1">
              Aplicar filtros
            </button>
            {hayFiltros && (
              <Link href={`/eventos/${params.id}/ventas/historial`} className="btn-secondary">
                Limpiar
              </Link>
            )}
          </div>
        </form>
      </details>

      {error ? (
        <p className="alert-error" role="alert">
          No se pudieron cargar las ventas. Recarga la página.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-muted">
              <span className="font-semibold text-ink">
                {boletas.length} {boletas.length === 1 ? "boleta" : "boletas"}
              </span>
              {" · "}
              {formatMoney(total)} en activas
            </p>
            <ExportVentasExcel boletas={boletas} marcas={marcas} espacioNombre={espacio?.nombre ?? "espacio"} />
          </div>

          <BoletasHistory
            boletas={boletas.slice(0, MAX_EN_PANTALLA)}
            expositorMap={expositorMap}
            eventoId={params.id}
            emptyMessage={hayFiltros ? "Ninguna boleta coincide con los filtros." : "Aún no hay ventas registradas."}
          />
          {boletas.length > MAX_EN_PANTALLA && (
            <p className="text-sm text-ink-muted text-center">
              Se muestran las {MAX_EN_PANTALLA} más recientes. El Excel incluye las {boletas.length}.
            </p>
          )}
        </>
      )}
    </main>
  );
}

function Campo({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="mt-1">{children}</div>
    </div>
  );
}
