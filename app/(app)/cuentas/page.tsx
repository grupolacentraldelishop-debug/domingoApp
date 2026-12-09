import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/ui/Header";
import { getPerfil } from "@/lib/perfil";
import { diaLocal } from "@/lib/caja";
import { nombreMes } from "@/lib/liquidaciones";
import { finDeMes, mesAnterior, mesSiguiente, type Cuenta } from "@/lib/gastos";
import { calcularMovimientos, cobradoPorMetodo, deudaPorMarca } from "@/lib/cuentas";
import { cn, formatMoney } from "@/lib/utils";
import { SaldoCuenta } from "@/components/cuentas/SaldoCuenta";

const METODO: Record<string, string> = { efectivo: "Efectivo", transferencia: "Transferencia", tarjeta: "Tarjeta" };
const r2 = (n: number) => Math.round(n * 100) / 100;
// Medianoche en Ecuador (UTC−5) de un día AAAA-MM-DD
const inicioDia = (dia: string) => `${dia}T05:00:00Z`;

type VentaSinCorte = {
  margen_marca: number;
  expositores: { marca_id: string; marcas: { nombre: string } };
};

export default async function CuentasPage({ searchParams }: { searchParams: { mes?: string } }) {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") redirect("/eventos");
  const supabase = createClient();
  // Los gastos fijos del mes cuentan como pendientes aunque nadie haya abierto Gastos
  await supabase.rpc("generar_gastos_fijos");

  const hoy = diaLocal(new Date());
  const mesActual = hoy.slice(0, 7);
  const mes = searchParams.mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(searchParams.mes) ? searchParams.mes : mesActual;

  const { data: saldos } = await supabase.from("saldos_iniciales").select("cuenta, fecha, monto");
  const inicio: Record<Cuenta, { fecha: string; monto: number }> = {
    banco: { fecha: "2026-12-01", monto: 0 },
    efectivo: { fecha: "2026-12-01", monto: 0 },
  };
  for (const s of saldos ?? []) if (s.cuenta === "banco" || s.cuenta === "efectivo") inicio[s.cuenta] = { fecha: s.fecha, monto: s.monto };
  const desde = inicio.banco.fecha < inicio.efectivo.fecha ? inicio.banco.fecha : inicio.efectivo.fecha;

  const [
    { data: boletas },
    { data: pagosMarca },
    { data: pagosGasto },
    { data: liquidaciones },
    { data: ventasSinCorte },
    { data: ajustes },
    { data: gastosPendientes },
    { data: sinVerificar },
    { data: boletasMes },
  ] = await Promise.all([
    supabase
      .from("boletas")
      .select("metodo_pago, total_pvp, fecha, verificada_at")
      .eq("estado", "activa")
      .gte("fecha", inicioDia(desde)),
    supabase.from("pagos_marca").select("fecha, metodo, monto").is("anulado_at", null).gte("fecha", desde),
    supabase.from("gasto_pagos").select("fecha, cuenta, monto").gte("fecha", desde),
    supabase
      .from("liquidaciones")
      .select("marca_id, monto_final, monto_pagado, marcas(nombre)")
      .is("acumulada_en", null)
      .neq("pago_estado", "pagado"),
    // Ventas que todavía no entran en un corte (sin productos propios ni pop-ups pagados fuera de la app)
    supabase
      .from("ventas")
      .select(
        "margen_marca, boletas!inner(estado), expositores!inner(marca_id, marcas!inner(nombre, es_dominga), eventos!inner(liquidado_fuera))"
      )
      .is("liquidacion_id", null)
      .eq("boletas.estado", "activa")
      .eq("expositores.marcas.es_dominga", false)
      .eq("expositores.eventos.liquidado_fuera", false),
    supabase.from("liquidacion_ajustes").select("marca_id, monto, marcas(nombre)").is("liquidacion_id", null),
    supabase.from("gastos").select("id, concepto, saldo, fecha, gasto_fijo_id").gt("saldo", 0).order("fecha"),
    supabase
      .from("boletas")
      .select("total_pvp, evento_id, eventos(nombre)")
      .eq("estado", "activa")
      .eq("metodo_pago", "transferencia")
      .is("verificada_at", null),
    supabase
      .from("boletas")
      .select("metodo_pago, total_pvp, verificada_at")
      .eq("estado", "activa")
      .gte("fecha", inicioDia(`${mes}-01`))
      .lt("fecha", inicioDia(mesSiguiente(mes) + "-01")),
  ]);

  const movimientos = calcularMovimientos({
    inicio,
    ventas: (boletas ?? []).map((b) => ({
      dia: diaLocal(b.fecha),
      metodo: b.metodo_pago,
      total: b.total_pvp ?? 0,
      verificada: !!b.verificada_at,
    })),
    pagosMarca: pagosMarca ?? [],
    pagosGasto: pagosGasto ?? [],
  });

  const nombre = (m: unknown) => (m as { nombre: string } | null)?.nombre ?? "Marca";
  const { aMarcas, marcasNosDeben } = deudaPorMarca(
    (liquidaciones ?? []).map((l) => ({ marcaId: l.marca_id, marca: nombre(l.marcas), saldo: l.monto_final - l.monto_pagado })),
    [
      ...((ventasSinCorte ?? []) as unknown as VentaSinCorte[]).map((v) => ({
        marcaId: v.expositores.marca_id,
        marca: v.expositores.marcas.nombre,
        monto: v.margen_marca,
      })),
      ...(ajustes ?? []).map((a) => ({ marcaId: a.marca_id, marca: nombre(a.marcas), monto: a.monto })),
    ]
  );
  const deudaMarcas = r2(aMarcas.reduce((s, m) => s + m.total, 0));
  const deudaLiquidada = r2(aMarcas.reduce((s, m) => s + m.liquidado, 0));
  const deudaSinCorte = r2(aMarcas.reduce((s, m) => s + m.sinCorte, 0));

  const gp = gastosPendientes ?? [];
  const gastosFijosPend = r2(gp.filter((g) => g.gasto_fijo_id).reduce((s, g) => s + g.saldo, 0));
  const gastosVarPend = r2(gp.filter((g) => !g.gasto_fijo_id).reduce((s, g) => s + g.saldo, 0));
  const totalGastosPend = r2(gastosFijosPend + gastosVarPend);

  const transferencias = new Map<string, { nombre: string; total: number; n: number }>();
  for (const b of sinVerificar ?? []) {
    const f = transferencias.get(b.evento_id) ?? { nombre: nombre(b.eventos), total: 0, n: 0 };
    f.total = r2(f.total + (b.total_pvp ?? 0));
    f.n += 1;
    transferencias.set(b.evento_id, f);
  }
  const totalSinVerificar = r2(Array.from(transferencias.values()).reduce((s, t) => s + t.total, 0));
  const totalNosDeben = r2(marcasNosDeben.reduce((s, m) => s + m.monto, 0) + totalSinVerificar);

  const mio = r2(movimientos.total - deudaMarcas - totalGastosPend);
  const metodosMes = cobradoPorMetodo(
    (boletasMes ?? []).map((b) => ({ metodo: b.metodo_pago, total: b.total_pvp ?? 0, verificada: !!b.verificada_at }))
  );
  const totalMes = r2(metodosMes.reduce((s, m) => s + m.total, 0));

  return (
    <>
      <Header />
      <main className="max-w-3xl mx-auto px-4 py-6 space-y-8">
        <h1 className="text-2xl">¿Cómo están las cuentas?</h1>

        <section aria-labelledby="mio-titulo" className="card space-y-3 border-rose-200">
          <h2 id="mio-titulo" className="text-sm text-ink-muted font-sans">Dinero que es realmente tuyo</h2>
          <p className={cn("text-3xl font-semibold tabular-nums", mio < 0 && "text-rose-700")}>{formatMoney(mio)}</p>
          <dl className="text-sm space-y-1">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">Debería haber en las cuentas</dt>
              <dd className="tabular-nums">{formatMoney(movimientos.total)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">− Lo que les debes a las marcas</dt>
              <dd className="tabular-nums">{formatMoney(deudaMarcas)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink-muted">− Gastos pendientes</dt>
              <dd className="tabular-nums">{formatMoney(totalGastosPend)}</dd>
            </div>
          </dl>
          {mio < 0 && (
            <p className="text-sm text-rose-700">
              Lo que hay no alcanza para pagar a las marcas y los gastos pendientes. Revisa también que los saldos de partida estén bien.
            </p>
          )}
        </section>

        <section aria-labelledby="cuentas-titulo" className="space-y-3">
          <h2 id="cuentas-titulo" className="text-lg">Debería haber en las cuentas</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {movimientos.cuentas.map((x) => (
              <SaldoCuenta key={x.cuenta} cuenta={x} hoy={hoy} />
            ))}
          </div>
          <p className="text-xs text-ink-muted">
            Tarjeta y transferencias llegan al banco; las transferencias cuentan cuando están verificadas.
            {movimientos.porVerificar > 0 && ` Hay ${formatMoney(movimientos.porVerificar)} en transferencias sin verificar desde la fecha de partida.`}
          </p>
        </section>

        <section aria-labelledby="marcas-titulo" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="marcas-titulo" className="text-lg">Les debes a las marcas</h2>
            <p className="font-semibold tabular-nums">{formatMoney(deudaMarcas)}</p>
          </div>
          {aMarcas.length === 0 ? (
            <p className="text-sm text-ink-muted">No les debes nada a las marcas.</p>
          ) : (
            <>
              <p className="text-xs text-ink-muted">
                {formatMoney(deudaLiquidada)} en liquidaciones por pagar (incluye lo acumulado) y {formatMoney(deudaSinCorte)} en
                ventas que todavía no entran en un corte (antes de descontar fee o stand).
              </p>
              <ul className="card p-0 divide-y divide-line">
                {aMarcas.map((m) => (
                  <li key={m.marcaId}>
                    <Link href={`/marcas/${m.marcaId}`} className="flex items-center gap-3 px-4 py-3 min-h-touch hover:bg-cream-50">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium break-words">{m.marca}</p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {m.liquidado > 0 && `Liquidado ${formatMoney(m.liquidado)}`}
                          {m.liquidado > 0 && m.sinCorte !== 0 && " · "}
                          {m.sinCorte !== 0 && `Sin corte ${formatMoney(m.sinCorte)}`}
                        </p>
                      </div>
                      <span className="tabular-nums font-semibold shrink-0">{formatMoney(m.total)}</span>
                      <ChevronRight className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section aria-labelledby="gastos-titulo" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="gastos-titulo" className="text-lg">Gastos pendientes</h2>
            <p className="font-semibold tabular-nums">{formatMoney(totalGastosPend)}</p>
          </div>
          <Link href="/gastos" className="card flex items-center gap-3 min-h-touch hover:bg-cream-50">
            <dl className="flex-1 text-sm space-y-1">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Fijos</dt>
                <dd className="tabular-nums">{formatMoney(gastosFijosPend)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Variables</dt>
                <dd className="tabular-nums">{formatMoney(gastosVarPend)}</dd>
              </div>
            </dl>
            <ChevronRight className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden />
          </Link>
        </section>

        <section aria-labelledby="deben-titulo" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="deben-titulo" className="text-lg">Te deben</h2>
            <p className="font-semibold tabular-nums">{formatMoney(totalNosDeben)}</p>
          </div>
          {totalNosDeben === 0 ? (
            <p className="text-sm text-ink-muted">Nadie te debe nada.</p>
          ) : (
            <ul className="card p-0 divide-y divide-line text-sm">
              {marcasNosDeben.map((m) => (
                <li key={m.marcaId}>
                  <Link href={`/marcas/${m.marcaId}`} className="flex items-center justify-between gap-3 px-4 py-3 min-h-touch hover:bg-cream-50">
                    <span className="min-w-0">
                      <span className="font-medium">{m.marca}</span>
                      <span className="block text-xs text-ink-muted">Saldo a tu favor: se descuenta en su siguiente corte</span>
                    </span>
                    <span className="tabular-nums font-semibold shrink-0">{formatMoney(m.monto)}</span>
                  </Link>
                </li>
              ))}
              {Array.from(transferencias.entries()).map(([id, t]) => (
                <li key={id}>
                  <Link href={`/eventos/${id}/caja`} className="flex items-center justify-between gap-3 px-4 py-3 min-h-touch hover:bg-cream-50">
                    <span className="min-w-0">
                      <span className="font-medium">Transferencias sin verificar</span>
                      <span className="block text-xs text-ink-muted">
                        {t.n} en {t.nombre}
                      </span>
                    </span>
                    <span className="tabular-nums font-semibold shrink-0">{formatMoney(t.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="metodo-titulo" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Link href={`/cuentas?mes=${mesAnterior(mes)}`} className="btn-icon" aria-label="Mes anterior" scroll={false}>
              <ChevronLeft size={20} />
            </Link>
            <h2 id="metodo-titulo" className="text-lg text-center">Cobrado en {nombreMes(mes)}</h2>
            {mes < mesActual ? (
              <Link href={`/cuentas?mes=${mesSiguiente(mes)}`} className="btn-icon" aria-label="Mes siguiente" scroll={false}>
                <ChevronRight size={20} />
              </Link>
            ) : (
              <span className="w-11" aria-hidden />
            )}
          </div>
          <p className="text-xs text-ink-muted text-center">Para cuadrar con el estado de cuenta del banco (todas las ventas del mes).</p>
          {metodosMes.length === 0 ? (
            <p className="text-sm text-ink-muted text-center">Sin ventas en {nombreMes(mes)}.</p>
          ) : (
            <dl className="card text-sm space-y-1.5">
              {metodosMes.map((m) => (
                <div key={m.metodo} className="flex justify-between gap-3">
                  <dt>
                    {METODO[m.metodo] ?? m.metodo}{" "}
                    <span className="text-xs text-ink-muted">
                      ({m.boletas} {m.boletas === 1 ? "venta" : "ventas"}
                      {m.sinVerificar > 0 && `, ${formatMoney(m.sinVerificar)} sin verificar`})
                    </span>
                  </dt>
                  <dd className="tabular-nums">{formatMoney(m.total)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-3 pt-1.5 border-t border-line font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatMoney(totalMes)}</dd>
              </div>
            </dl>
          )}
        </section>

        <p className="text-xs text-ink-muted">
          Los pop-ups pagados fuera de la app (Pop-Up #4, Fuerza Natural y Cuenca) no cuentan en lo que se les debe a las marcas.
        </p>
      </main>
    </>
  );
}
