"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { registrarError } from "@/lib/registro";
import { esErrorDeRed, mensajeAmigable } from "@/lib/errores";
import { aplicarPromociones, cargarPromos } from "@/lib/promociones";

export interface BoletaItem {
  producto_id: string;
  cantidad: number;
  /** Descuento total de la línea por promoción, calculado en el celular */
  descuento?: number;
  promocion_id?: string | null;
}

const PROMOS_CAMBIARON =
  "Las promociones cambiaron mientras armabas la venta. Revisa el total y confirma de nuevo.";

type ClienteSupabase = ReturnType<typeof createClient>;

/**
 * Vuelve a calcular los descuentos con los datos de la base. Si no coinciden
 * con los del celular, en una venta en vivo se avisa para que la vendedora vea
 * el total correcto; en una venta que se guardó sin conexión se respeta lo que
 * se cobró (el cliente ya pagó ese monto) y se deja constancia en el registro.
 */
async function validarDescuentos(
  supabase: ClienteSupabase,
  args: RegistrarBoletaArgs
): Promise<{ items: BoletaItem[] } | { error: string }> {
  const ids = args.items.map((i) => i.producto_id);
  const { data: productos, error } = await supabase
    .from("productos")
    .select("id, pvp, expositor_id")
    .in("id", ids);
  // Si falla la lectura, el RPC igual valida stock y coherencia del descuento
  if (error || !productos) return { items: args.items };

  const porId = new Map(productos.map((p) => [p.id, p]));
  const lineas = args.items.flatMap((i) => {
    const p = porId.get(i.producto_id);
    return p ? [{ productoId: p.id, expositorId: p.expositor_id, pvp: p.pvp, cantidad: i.cantidad }] : [];
  });
  const promos = await cargarPromos(supabase, Array.from(new Set(lineas.map((l) => l.expositorId))));
  const fecha = args.fecha ? new Date(args.fecha) : new Date();
  const calculado = aplicarPromociones(lineas, promos, fecha);
  const porProducto = new Map(calculado.lineas.map((l) => [l.productoId, l]));

  const centavos = (n: number | undefined) => Math.round((n ?? 0) * 100);
  const coincide = args.items.every(
    (i) => centavos(i.descuento) === centavos(porProducto.get(i.producto_id)?.descuento)
  );
  if (coincide) {
    return {
      items: args.items.map((i) => {
        const l = porProducto.get(i.producto_id);
        return {
          producto_id: i.producto_id,
          cantidad: i.cantidad,
          descuento: l?.descuento ?? 0,
          promocion_id: l && l.descuento > 0 ? l.promocionId : null,
        };
      }),
    };
  }

  if (!args.fecha) return { error: PROMOS_CAMBIARON };

  await registrarError("promociones al sincronizar", new Error("Descuento distinto al calculado"), {
    eventoId: args.eventoId,
    detalle: {
      boletaId: args.id,
      celular: args.items.map((i) => ({ producto: i.producto_id, descuento: i.descuento ?? 0 })),
      servidor: calculado.lineas.map((l) => ({ producto: l.productoId, descuento: l.descuento })),
    },
  });
  return { items: args.items };
}

export interface RegistrarBoletaArgs {
  eventoId: string;
  metodoPago: string;
  cliente: string | null;
  pideFactura: boolean;
  clienteIdentificacion: string | null;
  clienteRazonSocial: string | null;
  clienteEmail: string | null;
  clienteDireccion: string | null;
  clienteTelefono: string | null;
  items: BoletaItem[];
  comprobante?: string | null;
  /** Id generado en el celular: si la venta se reintenta, no se duplica */
  id?: string;
  /** Hora real de la venta, para las que se guardaron sin conexión */
  fecha?: string | null;
}

export type ResultadoBoleta =
  | { success: true; boletaId: string }
  | { error: string; reintentable: boolean };

// Errores de conexión o del servidor que pueden resolverse solos al reintentar
function esTransitorio(code: string | undefined, message: string) {
  return esErrorDeRed(message) || /^(08|53|57)/.test(code ?? "") || /timeout|503|502|504/i.test(message);
}

export async function registrarBoleta(args: RegistrarBoletaArgs): Promise<ResultadoBoleta> {
  if (args.items.length === 0) return { error: "Agrega al menos un producto", reintentable: false };

  const supabase = createClient();

  const validacion = await validarDescuentos(supabase, args);
  if ("error" in validacion) return { error: validacion.error, reintentable: false };

  const { data, error } = await supabase.rpc("registrar_boleta", {
    p_evento_id: args.eventoId,
    p_metodo_pago: args.metodoPago,
    p_cliente: args.cliente,
    p_pide_factura: args.pideFactura,
    p_cliente_identificacion: args.clienteIdentificacion,
    p_cliente_razon_social: args.clienteRazonSocial,
    p_cliente_email: args.clienteEmail,
    p_cliente_direccion: args.clienteDireccion,
    p_cliente_telefono: args.clienteTelefono,
    p_items: validacion.items as unknown as import("@/lib/supabase/types").Json,
    p_comprobante: args.comprobante?.slice(0, 60) ?? null,
    p_id: args.id ?? null,
    p_fecha: args.fecha ?? null,
  });

  if (error) {
    // Dos reintentos simultáneos con el mismo id: el segundo choca con la clave,
    // pero la venta ya quedó registrada
    if (error.code === "23505" && args.id) {
      return { success: true, boletaId: args.id };
    }
    // Sin sesión (expiró en pleno evento) la venta no se pierde: queda por enviar
    // hasta que la usuaria vuelva a iniciar sesión
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return {
        error: "Tu sesión expiró. Vuelve a iniciar sesión; la venta sigue guardada en este celular.",
        reintentable: true,
      };
    }
    const reintentable = esTransitorio(error.code, error.message);
    // El stock insuficiente es esperable; no hace falta guardarlo en el registro
    if (!/Stock insuficiente/.test(error.message)) {
      await registrarError("registrar venta", error, {
        eventoId: args.eventoId,
        detalle: { boletaId: args.id, items: args.items.length, sinConexion: Boolean(args.fecha) },
      });
    }
    return { error: mensajeAmigable(error), reintentable };
  }
  revalidatePath(`/eventos/${args.eventoId}/ventas`);
  revalidatePath(`/eventos/${args.eventoId}/caja`);
  revalidatePath(`/eventos/${args.eventoId}`);
  return { success: true, boletaId: data as string };
}

export async function anularBoleta(boletaId: string, eventoId: string, motivo: string) {
  const motivoLimpio = motivo.trim();
  if (motivoLimpio.length < 3) return { error: "Escribe el motivo de la anulación." };
  if (motivoLimpio.length > 300) return { error: "El motivo es muy largo (máximo 300 caracteres)." };

  const supabase = createClient();
  const { error } = await supabase.rpc("anular_boleta", {
    p_boleta_id: boletaId,
    p_motivo: motivoLimpio,
  });
  if (error) {
    if (error.message.includes("ya anulada")) {
      return { error: "Esta boleta ya fue anulada. Recarga la página para ver el cambio." };
    }
    if (error.message.includes("Sin permisos")) {
      return { error: "Tu cuenta no tiene permiso para anular boletas en este espacio." };
    }
    await registrarError("anular boleta", error, { eventoId, detalle: { boletaId } });
    return { error: mensajeAmigable(error) };
  }
  revalidatePath(`/eventos/${eventoId}/ventas`);
  revalidatePath(`/eventos/${eventoId}/ventas/anuladas`);
  revalidatePath(`/eventos/${eventoId}/reportes`);
  revalidatePath(`/eventos/${eventoId}`);
  return { success: true };
}

export async function verificarTransferencia(
  boletaId: string,
  eventoId: string,
  verificada: boolean,
  comprobante?: string
) {
  const supabase = createClient();
  const { error } = await supabase.rpc("verificar_transferencia", {
    p_boleta_id: boletaId,
    p_verificada: verificada,
    p_comprobante: comprobante?.trim().slice(0, 60) || null,
  });
  if (error) {
    if (error.message.includes("anulada")) return { error: "Esta boleta está anulada." };
    if (error.message.includes("Sin permisos")) {
      return { error: "Tu cuenta no tiene permiso para verificar transferencias aquí." };
    }
    await registrarError("verificar transferencia", error, { eventoId, detalle: { boletaId } });
    return { error: mensajeAmigable(error) };
  }
  revalidatePath(`/eventos/${eventoId}/caja`);
  revalidatePath(`/eventos/${eventoId}/ventas`);
  revalidatePath(`/eventos/${eventoId}/ventas/historial`);
  return { success: true };
}
