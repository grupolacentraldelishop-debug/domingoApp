import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/ui/Header";
import { getPerfil } from "@/lib/perfil";
import { diaLocal } from "@/lib/caja";
import { nombreMes } from "@/lib/liquidaciones";
import { finDeMes, mesAnterior, mesSiguiente, progresoCuotas } from "@/lib/gastos";
import { formatMoney } from "@/lib/utils";
import { GASTO_SELECT, aVista, type GastoRaw } from "@/components/gastos/mapear";
import { GastoFila } from "@/components/gastos/GastoFila";
import { RegistrarGasto } from "@/components/gastos/RegistrarGasto";
import { GastosFijos, type FijoVista } from "@/components/gastos/GastosFijos";
import { Categorias } from "@/components/gastos/Categorias";

export default async function GastosPage({ searchParams }: { searchParams: { mes?: string } }) {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") redirect("/eventos");
  const supabase = createClient();

  // Genera los gastos fijos del mes que falten (no repite los ya creados)
  await supabase.rpc("generar_gastos_fijos");

  const hoy = diaLocal(new Date());
  const mesActual = hoy.slice(0, 7);
  const mes = searchParams.mes && /^\d{4}-(0[1-9]|1[0-2])$/.test(searchParams.mes) ? searchParams.mes : mesActual;

  const [{ data: categorias }, { data: fijos }, { data: delMes }, { data: pendientes }, { data: eventos }, { data: propios }] =
    await Promise.all([
      supabase.from("categorias_gasto").select("id, nombre, activa").order("nombre"),
      supabase.from("gastos_fijos").select("*, categorias_gasto(nombre)").order("created_at"),
      supabase
        .from("gastos")
        .select(GASTO_SELECT)
        .gte("fecha", `${mes}-01`)
        .lte("fecha", finDeMes(mes))
        .order("fecha", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("gastos").select(GASTO_SELECT).gt("saldo", 0).order("fecha"),
      supabase.from("eventos").select("id, nombre").eq("tipo", "evento").order("fecha_inicio", { ascending: false }),
      supabase
        .from("productos")
        .select("id, descripcion, expositores!inner(marcas!inner(es_dominga))")
        .eq("expositores.marcas.es_dominga", true)
        .order("descripcion"),
    ]);

  const fs = fijos ?? [];
  const conCuotas = fs.filter((f) => f.cuotas_total).map((f) => f.id);
  const { data: cuotas } = conCuotas.length
    ? await supabase.from("gastos").select("gasto_fijo_id, monto, monto_pagado").in("gasto_fijo_id", conCuotas)
    : { data: [] };

  const fijosVista: FijoVista[] = fs.map((f) => ({
    id: f.id,
    nombre: f.nombre,
    monto: f.monto,
    diaPago: f.dia_pago,
    categoriaId: f.categoria_id,
    categoria: (f.categorias_gasto as { nombre: string } | null)?.nombre ?? null,
    desdeMes: f.desde_mes,
    cuotasTotal: f.cuotas_total,
    activo: f.activo,
    progreso: f.cuotas_total
      ? progresoCuotas(
          { monto: f.monto, cuotas_total: f.cuotas_total },
          (cuotas ?? []).filter((c) => c.gasto_fijo_id === f.id)
        )
      : null,
  }));

  const gastosMes = ((delMes ?? []) as unknown as GastoRaw[]).map(aVista);
  const porPagar = ((pendientes ?? []) as unknown as GastoRaw[]).map(aVista);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const totalMes = r2(gastosMes.reduce((s, g) => s + g.monto, 0));
  const pagadoMes = r2(gastosMes.reduce((s, g) => s + g.montoPagado, 0));
  const totalPendiente = r2(porPagar.reduce((s, g) => s + g.monto - g.montoPagado, 0));

  const porCategoria = new Map<string, number>();
  for (const g of gastosMes) porCategoria.set(g.categoria ?? "Sin categoría", r2((porCategoria.get(g.categoria ?? "Sin categoría") ?? 0) + g.monto));

  const activas = (categorias ?? []).filter((c) => c.activa).map((c) => ({ id: c.id, nombre: c.nombre }));
  // Un producto propio puede estar en varios espacios: se muestra una vez por nombre
  const productos = Array.from(
    new Map((propios ?? []).map((p) => [p.descripcion.trim().toLowerCase(), { id: p.id, nombre: p.descripcion }])).values()
  );

  return (
    <>
      <Header />
      <main className="max-w-3xl mx-auto px-4 py-6 space-y-8">
        <div className="space-y-3">
          <h1 className="text-2xl">Gastos</h1>
          <RegistrarGasto
            categorias={activas}
            hoy={hoy}
            eventos={(eventos ?? []).map((e) => ({ id: e.id, nombre: e.nombre }))}
            productos={productos}
          />
        </div>

        <section aria-labelledby="pendientes-titulo" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="pendientes-titulo" className="text-lg">
              Por pagar <span className="text-sm font-sans text-ink-muted">({porPagar.length})</span>
            </h2>
            {totalPendiente > 0 && <p className="text-sm font-semibold tabular-nums">{formatMoney(totalPendiente)}</p>}
          </div>
          {porPagar.length === 0 ? (
            <p className="text-sm text-ink-muted">No hay gastos pendientes.</p>
          ) : (
            <ul className="card p-0 divide-y divide-line">
              {porPagar.map((g) => (
                <GastoFila key={g.id} gasto={g} hoy={hoy} />
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="mes-titulo" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <Link href={`/gastos?mes=${mesAnterior(mes)}`} className="btn-icon" aria-label="Mes anterior">
              <ChevronLeft size={20} />
            </Link>
            <h2 id="mes-titulo" className="text-lg text-center">Gastos de {nombreMes(mes)}</h2>
            {mes < mesActual ? (
              <Link href={`/gastos?mes=${mesSiguiente(mes)}`} className="btn-icon" aria-label="Mes siguiente">
                <ChevronRight size={20} />
              </Link>
            ) : (
              <span className="w-11" aria-hidden />
            )}
          </div>
          <dl className="card grid grid-cols-3 gap-2 text-center">
            <div>
              <dt className="text-xs text-ink-muted">Total</dt>
              <dd className="font-semibold tabular-nums">{formatMoney(totalMes)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Pagado</dt>
              <dd className="font-semibold tabular-nums">{formatMoney(pagadoMes)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Falta</dt>
              <dd className="font-semibold tabular-nums text-rose-700">{formatMoney(r2(totalMes - pagadoMes))}</dd>
            </div>
          </dl>
          {porCategoria.size > 0 && (
            <ul className="text-sm space-y-1">
              {Array.from(porCategoria.entries())
                .sort((a, b) => b[1] - a[1])
                .map(([cat, total]) => (
                  <li key={cat} className="flex justify-between gap-3">
                    <span className="text-ink-muted">{cat}</span>
                    <span className="tabular-nums">{formatMoney(total)}</span>
                  </li>
                ))}
            </ul>
          )}
          {gastosMes.length === 0 ? (
            <p className="text-sm text-ink-muted">Sin gastos en {nombreMes(mes)}.</p>
          ) : (
            <ul className="card p-0 divide-y divide-line">
              {gastosMes.map((g) => (
                <GastoFila key={g.id} gasto={g} hoy={hoy} />
              ))}
            </ul>
          )}
        </section>

        <GastosFijos fijos={fijosVista} categorias={activas} mesActual={mesActual} />

        <Categorias categorias={categorias ?? []} />
      </main>
    </>
  );
}
