import Link from "next/link";
import { ChevronRight, Scissors } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/utils";
import { GastosPanel } from "@/components/reportes/GastosPanel";
import { LiquidacionCard } from "@/components/reportes/LiquidacionCard";
import { ExportCSV } from "@/components/reportes/ExportCSV";
import { construirReporteMarca } from "@/lib/reporte-marca";
import { Views } from "@/lib/supabase/types";
import { getPerfil } from "@/lib/perfil";
import { gananciaPropios, type VentaPropia } from "@/lib/productos-propios";
import { GananciaPropios } from "@/components/reportes/GananciaPropios";
import { GASTO_SELECT, aVista, type GastoRaw } from "@/components/gastos/mapear";
import { diaLocal } from "@/lib/caja";

export default async function ReportesPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const perfil = await getPerfil();
  const esAdmin = perfil?.rol === "admin";

  const [
    { data: liquidaciones },
    { data: gastos },
    { data: boletas },
    { data: facturacion },
    { data: evento },
    { data: ventas },
    { data: productos },
    { data: vitrinaVendidaAqui },
    { data: vendidoEnEventos },
    { data: ventasPropias },
    { data: categorias },
  ] = await Promise.all([
    supabase
      .from("liquidacion_marca")
      .select("*")
      .eq("evento_id", params.id)
      .order("nombre"),
    esAdmin
      ? supabase
          .from("gastos")
          .select(GASTO_SELECT)
          .eq("evento_id", params.id)
          .order("fecha", { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase
      .from("boletas")
      .select("id, total_pvp, total_dominga, total_descuento, metodo_pago, fecha")
      .eq("evento_id", params.id)
      .eq("estado", "activa"),
    supabase
      .from("ventas_con_datos_facturacion")
      .select("*")
      .eq("evento_id", params.id)
      .order("fecha", { ascending: false }),
    supabase.from("eventos").select("nombre, tipo").eq("id", params.id).single(),
    // Por marca del espacio (no por lugar de venta): así la liquidación de una marca
    // de la Vitrina incluye lo que se vendió de ella en los eventos.
    supabase
      .from("ventas")
      .select(
        "expositor_id, producto_id, descripcion, cantidad, pvp_unitario, pvp, margen_marca, descuento, productos(codigo), boletas!inner(estado), expositores!inner(evento_id)"
      )
      .eq("expositores.evento_id", params.id)
      .eq("boletas.estado", "activa"),
    supabase
      .from("productos")
      .select("expositor_id, codigo, descripcion, cantidad, vendidos, expositores!inner(evento_id)")
      .eq("expositores.evento_id", params.id),
    // Productos de la Vitrina vendidos en este espacio (se liquidan en la Vitrina)
    supabase
      .from("ventas")
      .select("pvp, boletas!inner(estado), expositores!inner(evento_id)")
      .eq("evento_id", params.id)
      .neq("expositores.evento_id", params.id)
      .eq("boletas.estado", "activa"),
    // Productos de este espacio vendidos en otros espacios (p. ej. Vitrina vendida en eventos)
    supabase
      .from("ventas")
      .select("pvp, boletas!inner(estado), expositores!inner(evento_id)")
      .neq("evento_id", params.id)
      .eq("expositores.evento_id", params.id)
      .eq("boletas.estado", "activa"),
    // Productos propios de Dominga de este espacio, con el costo guardado en cada venta
    esAdmin
      ? supabase
          .from("ventas")
          .select(
            "producto_id, descripcion, cantidad, pvp, costo_unitario, boletas!inner(estado), expositores!inner(evento_id, marcas!inner(es_dominga))"
          )
          .eq("expositores.evento_id", params.id)
          .eq("expositores.marcas.es_dominga", true)
          .eq("boletas.estado", "activa")
      : Promise.resolve({ data: [] as VentaPropia[] }),
    esAdmin
      ? supabase.from("categorias_gasto").select("id, nombre").eq("activa", true).order("nombre")
      : Promise.resolve({ data: [] }),
  ]);

  const sumaPvp = (rows: { pvp: number }[] | null) =>
    Math.round((rows ?? []).reduce((acc, r) => acc + r.pvp, 0) * 100) / 100;
  const totalVitrinaAqui = sumaPvp(vitrinaVendidaAqui);
  const totalVendidoFuera = sumaPvp(vendidoEnEventos);

  const reportePorMarca = (liq: Views<"liquidacion_marca">) =>
    construirReporteMarca(
      {
        nombre: liq.nombre ?? "",
        tieneIva: liq.tiene_iva ?? false,
        comisionDominga: liq.comision_dominga ?? 0,
      },
      (ventas ?? [])
        .filter((v) => v.expositor_id === liq.expositor_id)
        .map((v) => ({ ...v, codigo: v.productos?.codigo ?? null })),
      (productos ?? []).filter((p) => p.expositor_id === liq.expositor_id)
    );

  const liqs = liquidaciones ?? [];
  const gs = ((gastos ?? []) as unknown as GastoRaw[]).map(aVista);
  const bs = boletas ?? [];

  const totalVentas = bs.reduce((acc, b) => acc + (b.total_pvp ?? 0), 0);
  const totalDescuentos = bs.reduce((acc, b) => acc + (b.total_descuento ?? 0), 0);
  const totalDominga = liqs.reduce((acc, l) => acc + (l.total_margen_dominga ?? 0), 0);
  const totalGastos = gs.reduce((acc, g) => acc + g.monto, 0);
  const propios = gananciaPropios((ventasPropias ?? []) as VentaPropia[]);
  // Lo cobrado por productos propios ya está en los ingresos de Dominga; su costo se resta aquí
  const utilidadNeta = totalDominga - propios.costo - totalGastos;

  const ventasPorMetodo: Record<string, number> = {};
  bs.forEach((b) => {
    ventasPorMetodo[b.metodo_pago] = (ventasPorMetodo[b.metodo_pago] ?? 0) + (b.total_pvp ?? 0);
  });

  return (
    <main className="max-w-5xl mx-auto px-4 py-6 space-y-8">
      <div>
        <h1 className="text-2xl">Reportes</h1>
        <p className="text-sm text-ink-muted mt-0.5">{bs.length} boletas emitidas</p>
      </div>

      {esAdmin && (
        <Link
          href={`/eventos/${params.id}/cortes`}
          className="card flex items-center gap-3 min-h-touch hover:bg-cream-50"
        >
          <Scissors className="w-5 h-5 text-peri-600 shrink-0" aria-hidden />
          <div className="flex-1 min-w-0">
            <p className="font-semibold">Cortes y liquidaciones</p>
            <p className="text-sm text-ink-muted">
              {evento?.tipo === "vitrina"
                ? "Cerrar el mes y ver lo que se le debe a cada marca"
                : "Cerrar el evento y ver lo que se le debe a cada marca"}
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-ink-subtle shrink-0" aria-hidden />
        </Link>
      )}

      {/* Métricas principales */}
      <section>
        <h2 className="text-lg mb-3">Resumen financiero</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Total ventas" value={formatMoney(totalVentas)} />
          <StatCard label="Ingresos Dominga" value={formatMoney(totalDominga)} highlight />
          {esAdmin && (
            <>
              <StatCard label="Total gastos" value={formatMoney(totalGastos)} />
              <StatCard
                label="Utilidad neta"
                value={formatMoney(utilidadNeta)}
                highlight={utilidadNeta > 0}
                negative={utilidadNeta < 0}
              />
            </>
          )}
        </div>

        {esAdmin && propios.costo > 0 && (
          <p className="mt-3 text-sm text-ink-muted">
            &quot;Utilidad neta&quot; = ingresos de Dominga − costo de productos propios vendidos (
            <strong className="text-ink">{formatMoney(propios.costo)}</strong>) − gastos.
          </p>
        )}

        {totalDescuentos > 0 && (
          <p className="mt-3 text-sm text-ink-muted">
            Descuentos por promociones: <strong className="text-ink">{formatMoney(totalDescuentos)}</strong>{" "}
            (ya restados de &quot;Total ventas&quot;; la comisión se calcula sobre lo cobrado).
          </p>
        )}

        {(totalVitrinaAqui > 0 || totalVendidoFuera > 0) && (
          <ul className="mt-3 text-sm text-ink-muted space-y-1">
            {totalVitrinaAqui > 0 && (
              <li>
                &quot;Total ventas&quot; incluye <strong className="text-ink">{formatMoney(totalVitrinaAqui)}</strong> en
                productos de la Vitrina; esas marcas se liquidan en la Vitrina.
              </li>
            )}
            {totalVendidoFuera > 0 && (
              <li>
                Las liquidaciones incluyen <strong className="text-ink">{formatMoney(totalVendidoFuera)}</strong> vendidos
                en eventos, que no aparecen en &quot;Total ventas&quot; de este espacio.
              </li>
            )}
          </ul>
        )}

        {Object.keys(ventasPorMetodo).length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {Object.entries(ventasPorMetodo).map(([metodo, total]) => (
              <span key={metodo} className="text-sm bg-cream-100 px-3 py-1 rounded">
                {metodo}: <strong>{formatMoney(total)}</strong>
              </span>
            ))}
          </div>
        )}
      </section>

      {esAdmin && <GananciaPropios resumen={propios} />}

      {esAdmin && (
        <section>
          <h2 className="text-lg mb-3">Gastos</h2>
          <div className="max-w-lg">
            <GastosPanel
              evento={{ id: params.id, nombre: evento?.nombre ?? "" }}
              gastos={gs}
              categorias={(categorias ?? []).map((c) => ({ id: c.id, nombre: c.nombre }))}
              hoy={diaLocal(new Date())}
            />
          </div>
        </section>
      )}

      {/* Liquidación por marca */}
      <section>
        <h2 className="text-lg mb-3">Liquidación por marca</h2>
        {liqs.length === 0 ? (
          <p className="text-sm text-ink-muted">Sin marcas en este espacio.</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {liqs.map((liq) => (
              <LiquidacionCard
                key={liq.expositor_id}
                liq={liq}
                reporte={reportePorMarca(liq)}
                eventoNombre={evento?.nombre ?? ""}
              />
            ))}
          </div>
        )}
      </section>

      {/* Ventas con datos de facturación */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="text-lg">
            Ventas con datos de facturación{" "}
            <span className="text-sm font-sans font-normal text-ink-muted">({(facturacion ?? []).length})</span>
          </h2>
          {(facturacion ?? []).length > 0 && (
            <ExportCSV rows={facturacion ?? []} />
          )}
        </div>

        {(facturacion ?? []).length === 0 ? (
          <p className="text-sm text-ink-muted">
            Ninguna venta con datos de facturación registrada.
          </p>
        ) : (
          <div className="space-y-2">
            {(facturacion ?? []).map((f) => (
              <div key={f.boleta_id} className="card text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {f.cliente_razon_social ?? "—"}{" "}
                      {f.cliente_identificacion && (
                        <span className="text-ink-muted">({f.cliente_identificacion})</span>
                      )}
                    </p>
                    <p className="text-xs text-ink-subtle">
                      {f.cliente_email} · {f.cliente_telefono} · {f.cliente_direccion}
                    </p>
                  </div>
                  <p className="font-semibold shrink-0">{formatMoney(f.total_pvp)}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function StatCard({
  label,
  value,
  highlight,
  negative,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  negative?: boolean;
}) {
  return (
    <div className="card">
      <p className="label text-xs">{label}</p>
      <p
        className={
          negative
            ? "text-xl font-bold mt-1 text-rose-600"
            : highlight
            ? "text-xl font-bold mt-1 text-emerald-700"
            : "text-xl font-semibold mt-1"
        }
      >
        {value}
      </p>
    </div>
  );
}
