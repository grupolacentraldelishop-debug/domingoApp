import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, Lock, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { CierreCaja, type CierreGuardado } from "@/components/caja/CierreCaja";
import { DescargasCaja } from "@/components/caja/DescargasCaja";
import { TransferenciaVerificacion } from "@/components/ventas/TransferenciaVerificacion";
import {
  METODOS,
  METODO_LABEL,
  ZONA,
  diaLocal,
  etiquetaDia,
  resumenDia,
  resumenMarcasDia,
  type VentaCaja,
} from "@/lib/caja";
import { cn, formatMoney } from "@/lib/utils";

type Nombre = { nombre: string } | null;

function hora(iso: string) {
  return new Intl.DateTimeFormat("es-EC", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: ZONA,
  }).format(new Date(iso));
}

export default async function CajaPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { dia?: string };
}) {
  const supabase = createClient();

  const [{ data: espacio }, { data: boletasRaw, error }, { data: cierresRaw }, { data: ventasRaw }] = await Promise.all([
    supabase.from("eventos").select("nombre, tipo, fecha_inicio, fecha_fin").eq("id", params.id).single(),
    supabase
      .from("boletas")
      .select(
        "id, fecha, estado, metodo_pago, total_pvp, cliente, comprobante, verificada_at, registrador:profiles!boletas_registrado_por_fkey(nombre), verificador:profiles!boletas_verificada_por_fkey(nombre)"
      )
      .eq("evento_id", params.id)
      .order("fecha", { ascending: true }),
    supabase.from("cierres_caja").select("*, profiles(nombre)").eq("evento_id", params.id).order("dia"),
    // Lo vendido en este espacio, incluidas las marcas de la Vitrina vendidas aquí
    supabase
      .from("ventas")
      .select(
        "expositor_id, pvp, descuento, margen_marca, margen_dominga, boletas!inner(fecha, estado), expositores!inner(nombre, eventos!inner(tipo))"
      )
      .eq("evento_id", params.id),
  ]);

  if (!espacio) notFound();

  const boletas = (boletasRaw ?? []).map((b) => {
    const { registrador, verificador, ...rest } = b as typeof b & { registrador: Nombre; verificador: Nombre };
    return {
      ...rest,
      vendedora: registrador?.nombre ?? null,
      verificada_por_nombre: verificador?.nombre ?? null,
      dia: diaLocal(b.fecha),
    };
  });

  type VentaRaw = {
    expositor_id: string;
    pvp: number;
    descuento: number;
    margen_marca: number;
    margen_dominga: number;
    boletas: { fecha: string; estado: string };
    expositores: { nombre: string; eventos: { tipo: string } };
  };
  const ventas: VentaCaja[] = ((ventasRaw ?? []) as unknown as VentaRaw[]).map((v) => ({
    expositor_id: v.expositor_id,
    marca:
      v.expositores.eventos.tipo === "vitrina" && espacio?.tipo !== "vitrina"
        ? `${v.expositores.nombre} · Vitrina`
        : v.expositores.nombre,
    pvp: v.pvp,
    descuento: v.descuento,
    margen_marca: v.margen_marca,
    margen_dominga: v.margen_dominga,
    fecha: v.boletas.fecha,
    estado: v.boletas.estado,
  }));

  const cierres = (cierresRaw ?? []).map((c) => {
    const { profiles, ...rest } = c as typeof c & { profiles: Nombre };
    return { ...rest, cerrado_por_nombre: profiles?.nombre ?? null };
  });

  const hoy = diaLocal(new Date());
  const enCurso =
    espacio.tipo === "vitrina" || (hoy >= espacio.fecha_inicio && hoy <= (espacio.fecha_fin ?? hoy));
  const diasSet = new Set(boletas.map((b) => b.dia));
  cierres.forEach((c) => diasSet.add(c.dia));
  if (enCurso) diasSet.add(hoy);
  const dias = [...diasSet].sort().reverse();

  const dia =
    searchParams.dia && diasSet.has(searchParams.dia)
      ? searchParams.dia
      : diasSet.has(hoy)
        ? hoy
        : dias[0];

  const transferencias = boletas.filter((b) => b.metodo_pago === "transferencia" && b.estado === "activa");
  const pendientesPorDia = new Map<string, number>();
  for (const t of transferencias) {
    if (!t.verificada_at) pendientesPorDia.set(t.dia, (pendientesPorDia.get(t.dia) ?? 0) + 1);
  }
  const totalPendientes = [...pendientesPorDia.values()].reduce((s, n) => s + n, 0);
  const diasCerrados = new Set(cierres.map((c) => c.dia));

  return (
    <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl">Caja</h1>
        <p className="text-sm text-ink-muted mt-0.5">
          Resumen del día, cierre de caja y verificación de transferencias.
        </p>
      </div>

      {error && (
        <p className="alert-error" role="alert">
          No se pudieron cargar las ventas. Recarga la página.
        </p>
      )}

      {!dia ? (
        <div className="text-center py-10 text-ink-muted">
          <Wallet className="w-8 h-8 mx-auto mb-2 text-ink-subtle" aria-hidden />
          <p className="text-sm">Todavía no hay ventas en este espacio.</p>
        </div>
      ) : (
        <>
          {totalPendientes > 0 && (
            <p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <Clock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
              {totalPendientes === 1
                ? "Hay 1 transferencia por verificar en este espacio."
                : `Hay ${totalPendientes} transferencias por verificar en este espacio.`}{" "}
              Los días marcados con un punto las tienen.
            </p>
          )}

          <nav aria-label="Días con ventas" className="-mx-4 px-4 overflow-x-auto">
            <ul className="flex gap-2 pb-1 w-max">
              {dias.map((d) => {
                const activo = d === dia;
                const pendientes = pendientesPorDia.get(d) ?? 0;
                const cerrado = diasCerrados.has(d);
                return (
                  <li key={d}>
                    <Link
                      href={`/eventos/${params.id}/caja?dia=${d}`}
                      aria-current={activo ? "date" : undefined}
                      scroll={false}
                      className={cn(
                        "inline-flex items-center gap-1.5 min-h-touch px-3 rounded-full border text-sm whitespace-nowrap transition-colors",
                        activo
                          ? "border-rose-700 bg-rose-700 text-white"
                          : "border-line-strong bg-surface text-ink hover:bg-cream-50"
                      )}
                    >
                      {cerrado && <Lock className="w-3.5 h-3.5" aria-label="caja cerrada" />}
                      {d === hoy ? "Hoy" : etiquetaDia(d)}
                      {pendientes > 0 && (
                        <span
                          className={cn("w-2 h-2 rounded-full", activo ? "bg-amber-300" : "bg-amber-600")}
                          aria-label={`${pendientes} por verificar`}
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <ContenidoDia
            eventoId={params.id}
            dia={dia}
            boletas={boletas}
            ventas={ventas}
            cierre={cierres.find((c) => c.dia === dia) ?? null}
          />

          <DescargasCaja
            espacioNombre={espacio.nombre}
            cierres={cierres}
            transferencias={transferencias.map((t) => ({
              id: t.id,
              fecha: t.fecha,
              total_pvp: t.total_pvp,
              cliente: t.cliente,
              comprobante: t.comprobante,
              vendedora: t.vendedora,
              verificada_at: t.verificada_at,
              verificada_por_nombre: t.verificada_por_nombre,
            }))}
          />
        </>
      )}
    </main>
  );
}

type BoletaDia = {
  id: string;
  fecha: string;
  estado: string;
  metodo_pago: string;
  total_pvp: number;
  cliente: string;
  comprobante: string | null;
  verificada_at: string | null;
  verificada_por_nombre: string | null;
  vendedora: string | null;
  dia: string;
};

function ContenidoDia({
  eventoId,
  dia,
  boletas,
  ventas,
  cierre,
}: {
  eventoId: string;
  dia: string;
  boletas: BoletaDia[];
  ventas: VentaCaja[];
  cierre: CierreGuardado | null;
}) {
  const r = resumenDia(boletas, dia);
  const marcas = resumenMarcasDia(ventas, dia);
  const descuentoDia = marcas.reduce((s, m) => s + m.descuento, 0);
  const transferenciasDia = boletas.filter(
    (b) => b.dia === dia && b.metodo_pago === "transferencia" && b.estado === "activa"
  );
  const diaLabel = etiquetaDia(dia, { largo: true });

  return (
    <>
      <section aria-labelledby="resumen-titulo" className="card space-y-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="resumen-titulo" className="text-lg first-letter:uppercase">
            {diaLabel}
          </h2>
          <p className="text-xl font-semibold tabular-nums">{formatMoney(r.total)}</p>
        </div>

        <dl className="grid grid-cols-3 gap-2 text-center">
          {METODOS.map((m) => (
            <div key={m} className="rounded-lg bg-cream-50 border-hairline py-2.5 px-1">
              <dt className="text-xs text-ink-muted">{METODO_LABEL[m]}</dt>
              <dd className="font-semibold tabular-nums">{formatMoney(r.porMetodo[m].total)}</dd>
              <dd className="text-xs text-ink-muted">
                {r.porMetodo[m].boletas} {r.porMetodo[m].boletas === 1 ? "boleta" : "boletas"}
              </dd>
            </div>
          ))}
        </dl>

        <p className="text-sm text-ink-muted">
          {r.boletas} {r.boletas === 1 ? "boleta" : "boletas"}
          {r.anuladas > 0 && ` · ${r.anuladas} ${r.anuladas === 1 ? "anulada" : "anuladas"} (no suman)`}
        </p>

        {r.porVendedora.length > 0 && (
          <div>
            <h3 className="text-sm font-sans font-semibold mb-1">Por vendedora</h3>
            <ul className="text-sm divide-y divide-line border-y border-line">
              {r.porVendedora.map((v) => (
                <li key={v.nombre} className="flex justify-between gap-3 py-2">
                  <span>
                    {v.nombre}{" "}
                    <span className="text-ink-muted">
                      · {v.boletas} {v.boletas === 1 ? "boleta" : "boletas"}
                    </span>
                  </span>
                  <span className="tabular-nums font-medium">{formatMoney(v.total)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {marcas.length > 0 && (
          <div>
            <h3 className="text-sm font-sans font-semibold mb-1">Por marca</h3>
            {descuentoDia > 0 && (
              <p className="text-xs text-ink-muted mb-1">
                Descuentos por promociones del día: −{formatMoney(descuentoDia)} (ya restados del total).
              </p>
            )}
            <ul className="text-sm divide-y divide-line border-y border-line">
              {marcas.map((m) => (
                <li key={m.expositorId} className="py-2">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium min-w-0 break-words">{m.marca}</span>
                    <span className="tabular-nums font-medium shrink-0">{formatMoney(m.vendido)}</span>
                  </div>
                  <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                    Marca {formatMoney(m.marcaTotal)} · Dominga {formatMoney(m.dominga)}
                    {m.descuento > 0 && (
                      <span className="text-rose-800"> · Descuentos −{formatMoney(m.descuento)}</span>
                    )}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <CierreCaja
        key={dia}
        eventoId={eventoId}
        dia={dia}
        diaLabel={diaLabel}
        cierre={cierre}
        vivo={{
          efectivo: r.porMetodo.efectivo.total,
          tarjeta: r.porMetodo.tarjeta.total,
          transferencia: r.porMetodo.transferencia.total,
          boletas: r.boletas,
          anuladas: r.anuladas,
        }}
      />

      <section aria-labelledby="transferencias-titulo" className="space-y-2">
        <h2 id="transferencias-titulo" className="text-lg">
          Transferencias del día
        </h2>
        {transferenciasDia.length === 0 ? (
          <p className="text-sm text-ink-muted">No hubo ventas por transferencia este día.</p>
        ) : (
          <ul className="space-y-3">
            {transferenciasDia.map((t) => (
              <li key={t.id} className="card space-y-2">
                <div className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      #{t.id.slice(-6).toUpperCase()} · {hora(t.fecha)}
                    </p>
                    <p className="text-ink-muted truncate">
                      {t.cliente} · {t.vendedora ?? "—"}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums shrink-0">{formatMoney(t.total_pvp)}</p>
                </div>
                <TransferenciaVerificacion
                  key={`${t.id}-${t.verificada_at ?? "no"}-${t.comprobante ?? ""}`}
                  boletaId={t.id}
                  eventoId={eventoId}
                  comprobante={t.comprobante}
                  verificadaAt={t.verificada_at}
                  verificadaPorNombre={t.verificada_por_nombre}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
