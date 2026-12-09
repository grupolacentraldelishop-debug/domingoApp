import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/ui/Header";
import { getPerfil } from "@/lib/perfil";
import { diaLocal } from "@/lib/caja";
import { cn, formatDate, formatMoney } from "@/lib/utils";
import { MarcaAcciones } from "@/components/marcas/MarcaAcciones";
import { gananciaPropios } from "@/lib/productos-propios";
import { GananciaPropios } from "@/components/reportes/GananciaPropios";
import { EstadoChips } from "@/components/liquidaciones/EstadoChips";
import { periodoTexto } from "@/lib/liquidaciones";
import { PagosMarca, type PagoHistorial } from "@/components/pagos/PagosMarca";
import type { LiquidacionPorPagar } from "@/lib/pagos";

type Espacio = { id: string; nombre: string; tipo: string; fecha_inicio: string; fecha_fin: string | null };
type VentaRaw = {
  expositor_id: string;
  producto_id: string;
  descripcion: string;
  cantidad: number;
  costo_unitario: number | null;
  evento_id: string;
  pvp: number;
  descuento: number;
  margen_marca: number;
  margen_dominga: number;
  boletas: { fecha: string; estado: string };
};

const r2 = (n: number) => Math.round(n * 100) / 100;

function etiquetaMes(mes: string) {
  const texto = new Intl.DateTimeFormat("es-EC", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${mes}-15T12:00:00Z`)
  );
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export default async function MarcaPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { pagar?: string };
}) {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") redirect("/eventos");
  const supabase = createClient();

  const [{ data: marca }, { data: todas }, { data: liquidaciones }, { data: pagosRaw }] = await Promise.all([
    supabase
      .from("marcas")
      .select(
        "*, expositores(id, nombre, comision_dominga, tiene_iva, fee_participacion, estado, eventos(id, nombre, tipo, fecha_inicio, fecha_fin))"
      )
      .eq("id", params.id)
      .maybeSingle(),
    supabase.from("marcas").select("id, nombre").order("nombre"),
    supabase
      .from("liquidaciones")
      .select(
        "id, tipo, mes, periodo_inicio, periodo_fin, monto_final, monto_pagado, pago_estado, factura_estado, acumulada_en, eventos(nombre)"
      )
      .eq("marca_id", params.id)
      .order("periodo_inicio", { ascending: false }),
    supabase
      .from("pagos_marca")
      .select(
        "id, fecha, monto, metodo, comprobante, nota, anulado_at, motivo_anulacion, pago_aplicaciones(liquidacion_id, monto, liquidaciones(tipo, mes, periodo_inicio, periodo_fin))"
      )
      .eq("marca_id", params.id)
      .order("fecha", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);
  if (!marca) notFound();

  const liqs = liquidaciones ?? [];
  // Lo que se le debe: cortes sin pagar del todo y que no se sumaron a otro corte
  const deuda =
    Math.round(
      liqs
        .filter((l) => !l.acumulada_en && l.pago_estado !== "pagado")
        .reduce((s, l) => s + (l.monto_final - l.monto_pagado), 0) * 100
    ) / 100;
  const facturasPendientes = liqs.filter((l) => l.factura_estado === "pendiente" && l.monto_final > 0).length;

  const porPagar: LiquidacionPorPagar[] = liqs
    .filter((l) => !l.acumulada_en && l.pago_estado !== "pagado" && l.monto_final - l.monto_pagado > 0)
    .map((l) => ({
      id: l.id,
      periodo: periodoTexto(l),
      periodoFin: l.periodo_fin,
      saldo: Math.round((l.monto_final - l.monto_pagado) * 100) / 100,
    }));

  const pagos: PagoHistorial[] = (pagosRaw ?? []).map((p) => ({
    id: p.id,
    fecha: p.fecha,
    monto: p.monto,
    metodo: p.metodo,
    comprobante: p.comprobante,
    nota: p.nota,
    anulado: !!p.anulado_at,
    motivoAnulacion: p.motivo_anulacion,
    lineas: (p.pago_aplicaciones ?? []).map((a) => {
      const l = a.liquidaciones as { tipo: string; mes: string | null; periodo_inicio: string; periodo_fin: string } | null;
      return { liquidacionId: a.liquidacion_id, periodo: l ? periodoTexto(l) : "Liquidación", monto: a.monto };
    }),
  }));

  const participaciones = (marca.expositores ?? [])
    .map((x) => ({ ...x, espacio: x.eventos as unknown as Espacio }))
    .filter((x) => x.espacio)
    .sort((a, b) => (b.espacio.fecha_inicio > a.espacio.fecha_inicio ? 1 : -1));
  const ids = participaciones.map((p) => p.id);

  const { data: ventasRaw } = ids.length
    ? await supabase
        .from("ventas")
        .select(
          "expositor_id, evento_id, producto_id, descripcion, cantidad, costo_unitario, pvp, descuento, margen_marca, margen_dominga, boletas!inner(fecha, estado)"
        )
        .in("expositor_id", ids)
        .eq("boletas.estado", "activa")
    : { data: [] };
  const ventas = (ventasRaw ?? []) as unknown as VentaRaw[];

  // Nombres de los espacios donde se vendieron productos de otro espacio (Vitrina en pop-ups)
  const otrosEspacios = Array.from(
    new Set(ventas.filter((v) => !participaciones.some((p) => p.espacio.id === v.evento_id)).map((v) => v.evento_id))
  );
  const { data: espaciosVenta } = otrosEspacios.length
    ? await supabase.from("eventos").select("id, nombre").in("id", otrosEspacios)
    : { data: [] };
  const nombreEspacio = new Map<string, string>([
    ...participaciones.map((p) => [p.espacio.id, p.espacio.nombre] as [string, string]),
    ...(espaciosVenta ?? []).map((e) => [e.id, e.nombre] as [string, string]),
  ]);

  const resumen = participaciones.map((p) => {
    const propias = ventas.filter((v) => v.expositor_id === p.id);
    const suma = (f: (v: VentaRaw) => number) => r2(propias.reduce((s, v) => s + f(v), 0));
    const fuera = new Map<string, number>();
    const porMes = new Map<string, number>();
    for (const v of propias) {
      if (v.evento_id !== p.espacio.id) fuera.set(v.evento_id, r2((fuera.get(v.evento_id) ?? 0) + v.pvp));
      const mes = diaLocal(v.boletas.fecha).slice(0, 7);
      porMes.set(mes, r2((porMes.get(mes) ?? 0) + v.pvp));
    }
    return {
      ...p,
      vendido: suma((v) => v.pvp),
      descuento: suma((v) => v.descuento),
      marcaTotal: suma((v) => v.margen_marca),
      dominga: suma((v) => v.margen_dominga),
      fuera: Array.from(fuera.entries()).map(([id, total]) => ({ nombre: nombreEspacio.get(id) ?? "Otro espacio", total })),
      porMes: Array.from(porMes.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1)),
    };
  });

  const total = {
    vendido: r2(resumen.reduce((s, p) => s + p.vendido, 0)),
    marcaTotal: r2(resumen.reduce((s, p) => s + p.marcaTotal, 0)),
    dominga: r2(resumen.reduce((s, p) => s + p.dominga, 0)),
  };

  const contacto = [
    marca.contacto,
    marca.telefono,
    marca.email,
    marca.ruc ? `RUC ${marca.ruc}` : null,
  ].filter(Boolean);

  return (
    <>
      <Header />
      <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        <div>
          <Link
            href="/marcas"
            className="inline-flex items-center gap-1 min-h-touch text-sm text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden />
            Marcas
          </Link>
          <h1 className="text-2xl break-words">{marca.nombre}</h1>
          <p className="text-sm text-ink-muted mt-0.5">
            {marca.es_dominga
              ? "Productos propios de Dominga: sin comisión ni liquidación"
              : `${marca.tiene_iva ? "Factura con IVA 15%" : "Sin IVA"} · ${marca.comision_dominga}% de comisión por defecto`}
          </p>
          {contacto.length > 0 && <p className="text-sm mt-1 break-words">{contacto.join(" · ")}</p>}
          {marca.datos_bancarios && (
            <p className="text-sm text-ink-muted mt-1 whitespace-pre-line break-words">{marca.datos_bancarios}</p>
          )}
          {marca.notas && <p className="text-sm text-ink-muted italic mt-1 whitespace-pre-line">{marca.notas}</p>}
        </div>

        <MarcaAcciones marca={marca} otras={(todas ?? []).filter((m) => m.id !== marca.id)} />

        <section aria-labelledby="totales-titulo" className="card">
          <h2 id="totales-titulo" className="sr-only">Totales</h2>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div>
              <dt className="text-xs text-ink-muted">Vendido</dt>
              <dd className="font-semibold tabular-nums">{formatMoney(total.vendido)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Para la marca</dt>
              <dd className="font-semibold tabular-nums">{formatMoney(total.marcaTotal)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Para Dominga</dt>
              <dd className="font-semibold tabular-nums text-rose-700">{formatMoney(total.dominga)}</dd>
            </div>
          </dl>
        </section>

        {marca.es_dominga && <GananciaPropios resumen={gananciaPropios(ventas)} titulo="Ganancia por producto" />}

        {!marca.es_dominga && liqs.length > 0 && (
          <section aria-labelledby="liqs-titulo" className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="liqs-titulo" className="text-lg">
                Liquidaciones <span className="text-sm font-sans text-ink-muted">({liqs.length})</span>
              </h2>
              <p className="text-sm">
                {deuda >= 0 ? "Se le debe " : "Debe a Dominga "}
                <strong className={deuda < 0 ? "text-rose-700" : undefined}>{formatMoney(Math.abs(deuda))}</strong>
                {facturasPendientes > 0 &&
                  ` · ${facturasPendientes} ${facturasPendientes === 1 ? "factura pendiente" : "facturas pendientes"}`}
              </p>
            </div>
            <ul className="card p-0 divide-y divide-line">
              {liqs.map((l) => (
                <li key={l.id}>
                  <Link href={`/liquidaciones/${l.id}`} className="flex items-center gap-3 px-4 py-3 min-h-touch hover:bg-cream-50">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium">{periodoTexto(l)}</p>
                      <p className="text-xs text-ink-muted">{(l.eventos as { nombre: string } | null)?.nombre}</p>
                      <EstadoChips pago={l.pago_estado} factura={l.factura_estado} />
                    </div>
                    <span className="text-right shrink-0">
                      <span className={cn("block tabular-nums font-semibold", l.monto_final < 0 && "text-rose-700")}>
                        {formatMoney(l.monto_final)}
                      </span>
                      {l.pago_estado === "parcial" && (
                        <span className="block text-xs text-ink-muted tabular-nums">
                          falta {formatMoney(l.monto_final - l.monto_pagado)}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!marca.es_dominga && (liqs.length > 0 || pagos.length > 0) && (
          <PagosMarca
            marca={{ id: marca.id, nombre: marca.nombre, telefono: marca.telefono }}
            pendientes={porPagar}
            pagos={pagos}
            hoy={diaLocal(new Date())}
            pagarPrimero={searchParams.pagar ?? null}
          />
        )}

        <section aria-labelledby="espacios-titulo" className="space-y-3">
          <h2 id="espacios-titulo" className="text-lg">
            Espacios <span className="text-sm font-sans text-ink-muted">({resumen.length})</span>
          </h2>
          {resumen.length === 0 && <p className="text-sm text-ink-muted">Esta marca todavía no está en ningún espacio.</p>}
          {resumen.map((p) => {
            const esVitrina = p.espacio.tipo === "vitrina";
            return (
              <article key={p.id} className="card space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span
                      className={cn(
                        "inline-block text-xs font-medium px-2 py-0.5 rounded-full mb-1",
                        esVitrina ? "bg-cream-200 text-ink" : "bg-rose-100 text-rose-800"
                      )}
                    >
                      {esVitrina ? "Vitrina" : "Pop-up"}
                    </span>
                    <h3 className="font-semibold break-words">{p.espacio.nombre}</h3>
                    <p className="text-xs text-ink-muted">
                      {esVitrina
                        ? `Desde ${formatDate(p.espacio.fecha_inicio)}`
                        : `${formatDate(p.espacio.fecha_inicio)} – ${formatDate(p.espacio.fecha_fin ?? p.espacio.fecha_inicio)}`}
                      {p.nombre.trim() !== marca.nombre && ` · aquí como «${p.nombre.trim()}»`}
                    </p>
                  </div>
                  <p className="text-lg font-semibold tabular-nums shrink-0">{formatMoney(p.vendido)}</p>
                </div>

                <p className="text-xs text-ink-muted">
                  {p.comision_dominga}% comisión · {p.tiene_iva ? "con IVA" : "sin IVA"}
                  {p.fee_participacion > 0 &&
                    ` · fee ${formatMoney(p.fee_participacion)}${p.estado === "pagado" ? " (pagado)" : " (pendiente)"}`}
                </p>

                <dl className="text-sm space-y-1">
                  {p.descuento > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-ink-muted">Descuentos por promociones</dt>
                      <dd className="tabular-nums">−{formatMoney(p.descuento)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Para la marca</dt>
                    <dd className="tabular-nums">{formatMoney(p.marcaTotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-muted">Para Dominga</dt>
                    <dd className="tabular-nums text-rose-700">{formatMoney(p.dominga)}</dd>
                  </div>
                </dl>

                {p.fuera.length > 0 && (
                  <ul className="text-sm text-ink-muted space-y-0.5">
                    {p.fuera.map((f) => (
                      <li key={f.nombre}>
                        Incluye {formatMoney(f.total)} vendidos en {f.nombre}
                      </li>
                    ))}
                  </ul>
                )}

                {esVitrina && p.porMes.length > 0 && (
                  <div>
                    <h4 className="text-sm font-sans font-semibold mb-1">Por mes</h4>
                    <ul className="text-sm divide-y divide-line border-y border-line">
                      {p.porMes.map(([mes, totalMes]) => (
                        <li key={mes} className="flex justify-between py-1.5">
                          <span>{etiquetaMes(mes)}</span>
                          <span className="tabular-nums">{formatMoney(totalMes)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <Link
                  href={`/eventos/${p.espacio.id}/reportes`}
                  className="inline-flex items-center gap-1 min-h-touch text-sm font-medium text-rose-700 hover:underline"
                >
                  Ver reportes del espacio
                  <ChevronRight className="w-4 h-4" aria-hidden />
                </Link>
              </article>
            );
          })}
        </section>
      </main>
    </>
  );
}
