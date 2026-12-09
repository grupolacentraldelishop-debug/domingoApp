import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/ui/Header";
import { getPerfil } from "@/lib/perfil";
import { periodoTexto, type DatosLiquidacion } from "@/lib/liquidaciones";
import { LiquidacionDetalle } from "@/components/liquidaciones/LiquidacionDetalle";

type VentaRaw = {
  id: string;
  descripcion: string;
  cantidad: number;
  pvp_unitario: number;
  pvp: number;
  descuento: number;
  evento_id: string;
  boletas: { fecha: string; estado: string };
};

export default async function LiquidacionPage({ params }: { params: { id: string } }) {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") redirect("/eventos");
  const supabase = createClient();

  const { data: l } = await supabase
    .from("liquidaciones")
    .select("*, marcas(id, nombre, telefono), eventos(nombre, tipo), expositores(nombre)")
    .eq("id", params.id)
    .maybeSingle();
  if (!l) notFound();

  const [{ data: cargos }, { data: ajustes }, { data: ajustesSiguiente }, { data: ventasRaw }, { data: absorbidas }, { data: destino }] =
    await Promise.all([
      supabase.from("liquidacion_cargos").select("id, concepto, descripcion, monto").eq("liquidacion_id", l.id).order("created_at"),
      supabase.from("liquidacion_ajustes").select("id, monto, motivo, created_at").eq("liquidacion_id", l.id).order("created_at"),
      supabase
        .from("liquidacion_ajustes")
        .select("id, monto, motivo, created_at")
        .eq("liquidacion_origen_id", l.id)
        .is("liquidacion_id", null)
        .order("created_at"),
      supabase
        .from("ventas")
        .select("id, descripcion, cantidad, pvp_unitario, pvp, descuento, evento_id, boletas!inner(fecha, estado)")
        .eq("liquidacion_id", l.id)
        .order("created_at"),
      supabase
        .from("liquidaciones")
        .select("id, tipo, mes, periodo_inicio, periodo_fin, monto_final, monto_pagado")
        .eq("acumulada_en", l.id),
      l.acumulada_en
        ? supabase
            .from("liquidaciones")
            .select("id, tipo, mes, periodo_inicio, periodo_fin")
            .eq("id", l.acumulada_en)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  const ventas = (ventasRaw ?? []) as unknown as VentaRaw[];
  const { data: aplicaciones } = await supabase
    .from("pago_aplicaciones")
    .select("monto, pagos_marca(id, fecha, metodo, comprobante, anulado_at)")
    .eq("liquidacion_id", l.id);
  const pagos = (aplicaciones ?? [])
    .map((a) => {
      const p = a.pagos_marca as { id: string; fecha: string; metodo: string; comprobante: string | null; anulado_at: string | null } | null;
      return p
        ? { id: p.id, fecha: p.fecha, monto: a.monto, metodo: p.metodo, comprobante: p.comprobante, anulado: !!p.anulado_at }
        : null;
    })
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  const otros = Array.from(new Set(ventas.map((v) => v.evento_id).filter((id) => id !== l.evento_id)));
  const { data: espacios } = otros.length
    ? await supabase.from("eventos").select("id, nombre").in("id", otros)
    : { data: [] };
  const nombreEspacio = new Map((espacios ?? []).map((e) => [e.id, e.nombre]));

  const archivoUrl = l.factura_archivo
    ? (await supabase.storage.from("facturas").createSignedUrl(l.factura_archivo, 60 * 30)).data?.signedUrl ?? null
    : null;

  const marca = l.marcas as { id: string; nombre: string; telefono: string | null } | null;
  const espacio = l.eventos as { nombre: string; tipo: string } | null;
  const periodo = periodoTexto(l);

  const datos: DatosLiquidacion = {
    marca: marca?.nombre ?? "Marca",
    espacio: espacio?.nombre ?? "",
    periodo,
    fechaCorte: l.created_at,
    tieneIva: l.tiene_iva,
    comision: l.comision_dominga,
    lineas: ventas.map((v) => ({
      fecha: v.boletas.fecha,
      descripcion: v.descripcion,
      cantidad: v.cantidad,
      lista: Math.round((v.pvp + v.descuento) * 100) / 100,
      descuento: v.descuento,
      cobrado: v.pvp,
      vendidoEn: v.evento_id !== l.evento_id ? nombreEspacio.get(v.evento_id) ?? "otro espacio" : null,
    })),
    totales: {
      lista: l.total_lista,
      descuento: l.total_descuento,
      cobrado: l.total_cobrado,
      dominga: l.total_dominga,
      marca: l.total_marca,
      iva: l.total_iva,
    },
    cargos: (cargos ?? []).map((c) => ({ descripcion: c.descripcion, monto: c.monto })),
    ajustes: (ajustes ?? []).map((a) => ({ motivo: a.motivo, monto: a.monto })),
    saldoAnterior: l.saldo_anterior,
    montoFinal: l.monto_final,
  };

  const editable = l.monto_pagado === 0 && !l.acumulada_en;

  return (
    <>
      <Header />
      <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        <div>
          <Link
            href={`/eventos/${l.evento_id}/cortes`}
            className="inline-flex items-center gap-1 min-h-touch text-sm text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden />
            Cortes de {espacio?.nombre ?? "este espacio"}
          </Link>
          <p className="text-xs font-medium uppercase tracking-wide text-ink-subtle">{periodo}</p>
          <h1 className="text-2xl break-words">
            {marca ? (
              <Link href={`/marcas/${marca.id}`} className="hover:underline">
                {marca.nombre}
              </Link>
            ) : (
              "Marca"
            )}
          </h1>
          <p className="text-sm text-ink-muted">
            {espacio?.nombre}
            {l.tiene_iva ? " · con IVA 15%" : ""} · {l.comision_dominga}% de comisión
          </p>
        </div>

        <LiquidacionDetalle
          liquidacion={{
            id: l.id,
            eventoId: l.evento_id,
            pagoEstado: l.pago_estado,
            facturaEstado: l.factura_estado,
            facturaNumero: l.factura_numero,
            facturaFecha: l.factura_fecha,
            facturaArchivo: l.factura_archivo,
            editable,
            marcaId: l.marca_id,
            montoPagado: l.monto_pagado,
          }}
          datos={datos}
          cargos={cargos ?? []}
          ajustesSiguiente={ajustesSiguiente ?? []}
          anuladas={ventas.filter((v) => v.boletas.estado !== "activa").map((v) => v.id)}
          lineaIds={ventas.map((v) => v.id)}
          archivoUrl={archivoUrl}
          telefono={marca?.telefono ?? null}
          absorbidas={(absorbidas ?? []).map((a) => ({
            id: a.id,
            periodo: periodoTexto(a),
            saldo: Math.round((a.monto_final - a.monto_pagado) * 100) / 100,
          }))}
          destino={destino ? { id: destino.id, periodo: periodoTexto(destino) } : null}
          pagos={pagos}
        />
      </main>
    </>
  );
}
