import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getPerfil } from "@/lib/perfil";
import { diaLocal } from "@/lib/caja";
import { CortesClient, type LiquidacionResumen, type VentaPendienteFecha } from "@/components/liquidaciones/CortesClient";
import type { ParticipacionCorte } from "@/lib/liquidaciones";

export default async function CortesPage({ params }: { params: { id: string } }) {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") redirect(`/eventos/${params.id}/reportes`);
  const supabase = createClient();

  const [{ data: evento }, { data: expositores }, { data: liquidaciones }] = await Promise.all([
    supabase
      .from("eventos")
      .select("id, nombre, tipo, estado, fecha_inicio, fecha_fin, liquidado_fuera")
      .eq("id", params.id)
      .maybeSingle(),
    supabase
      .from("expositores")
      .select("id, nombre, marca_id, estado, fee_participacion, pago_envio, marcas(es_dominga)")
      .eq("evento_id", params.id)
      .order("nombre"),
    supabase
      .from("liquidaciones")
      .select(
        "id, expositor_id, marca_id, tipo, mes, periodo_inicio, periodo_fin, total_cobrado, total_marca, monto_final, pago_estado, factura_estado, created_at, marcas(nombre)"
      )
      .eq("evento_id", params.id)
      .order("created_at", { ascending: false }),
  ]);
  if (!evento) notFound();

  const xs = expositores ?? [];
  const ids = xs.map((x) => x.id);
  const marcaIds = Array.from(new Set(xs.map((x) => x.marca_id)));

  const [{ data: ventas }, { data: ajustes }, { data: acumuladas }] = await Promise.all([
    ids.length
      ? supabase
          .from("ventas")
          .select("expositor_id, cantidad, pvp, descuento, margen_marca, margen_dominga, boletas!inner(fecha, estado)")
          .in("expositor_id", ids)
          .is("liquidacion_id", null)
          .eq("boletas.estado", "activa")
      : Promise.resolve({ data: [] }),
    marcaIds.length
      ? supabase.from("liquidacion_ajustes").select("marca_id, monto").in("marca_id", marcaIds).is("liquidacion_id", null)
      : Promise.resolve({ data: [] }),
    marcaIds.length
      ? supabase
          .from("liquidaciones")
          .select("marca_id, monto_final, monto_pagado")
          .in("marca_id", marcaIds)
          .eq("pago_estado", "acumulado")
          .is("acumulada_en", null)
      : Promise.resolve({ data: [] }),
  ]);

  const sumarPorMarca = (filas: { marca_id: string; monto: number }[]) => {
    const m = new Map<string, number>();
    for (const f of filas) m.set(f.marca_id, Math.round(((m.get(f.marca_id) ?? 0) + f.monto) * 100) / 100);
    return Array.from(m.entries());
  };

  const participaciones: (Omit<ParticipacionCorte, "yaCortada">)[] = xs.map((x) => ({
    id: x.id,
    nombre: x.nombre.trim(),
    marcaId: x.marca_id,
    esDominga: !!(x.marcas as { es_dominga: boolean } | null)?.es_dominga,
    estado: x.estado,
    fee: x.fee_participacion,
    envio: x.pago_envio,
  }));

  const pendientes: VentaPendienteFecha[] = (ventas ?? []).map((v) => {
    const b = v.boletas as unknown as { fecha: string };
    return {
      expositor_id: v.expositor_id,
      cantidad: v.cantidad,
      pvp: v.pvp,
      descuento: v.descuento,
      margen_marca: v.margen_marca,
      margen_dominga: v.margen_dominga,
      dia: diaLocal(b.fecha),
    };
  });

  const lista: LiquidacionResumen[] = (liquidaciones ?? []).map((l) => ({
    id: l.id,
    expositorId: l.expositor_id,
    marca: (l.marcas as { nombre: string } | null)?.nombre ?? "Marca",
    tipo: l.tipo,
    mes: l.mes,
    periodoInicio: l.periodo_inicio,
    periodoFin: l.periodo_fin,
    cobrado: l.total_cobrado,
    final: l.monto_final,
    pagoEstado: l.pago_estado,
    facturaEstado: l.factura_estado,
  }));

  return (
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <div>
        <Link
          href={`/eventos/${params.id}/reportes`}
          className="inline-flex items-center gap-1 min-h-touch text-sm text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden />
          Reportes
        </Link>
        <h1 className="text-2xl">Cortes y liquidaciones</h1>
        <p className="text-sm text-ink-muted mt-0.5">
          {evento.tipo === "vitrina"
            ? "Cada mes se cierra y se genera la liquidación de cada marca, con lo vendido en la Vitrina y en los pop-ups."
            : "Al cerrar el pop-up se genera la liquidación de cada marca con lo que vendió aquí. Los productos de la Vitrina se liquidan en su mes."}
        </p>
      </div>

      <CortesClient
        evento={{
          id: evento.id,
          tipo: evento.tipo as "evento" | "vitrina",
          estado: evento.estado,
          liquidadoFuera: evento.liquidado_fuera,
        }}
        hoy={diaLocal(new Date())}
        participaciones={participaciones}
        pendientes={pendientes}
        ajustesPendientes={sumarPorMarca(ajustes ?? [])}
        saldosAcumulados={sumarPorMarca(
          (acumuladas ?? []).map((a) => ({ marca_id: a.marca_id, monto: a.monto_final - a.monto_pagado }))
        )}
        liquidaciones={lista}
      />
    </main>
  );
}
