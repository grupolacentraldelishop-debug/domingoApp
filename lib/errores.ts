// Traduce errores de Supabase/Postgres y de red a mensajes que una vendedora
// entiende y sabe qué hacer. No usar en código de servidor que deba registrar
// el detalle técnico: para eso está registrarError() en lib/registro.ts.

export type ErrorLike = { code?: string | null; message?: string | null } | null | undefined;

const GENERICO = "Algo salió mal. Intenta de nuevo; si sigue pasando, avisa a una admin.";

export function esErrorDeRed(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  return /failed to fetch|fetch failed|networkerror|network request failed|load failed|timeout|tiempo de espera|econnreset|enotfound/i.test(
    msg
  );
}

export function mensajeAmigable(error: ErrorLike): string {
  const code = error?.code ?? "";
  const msg = error?.message ?? "";

  if (esErrorDeRed(msg)) {
    return "No hay conexión con el servidor. Revisa el internet e intenta de nuevo.";
  }

  const stock = msg.match(/Stock insuficiente para "(.+)": disponibles (\d+), solicitados (\d+)/);
  if (stock) {
    const [, nombre, quedan, pedidos] = stock;
    return quedan === "0"
      ? `"${nombre}" ya se vendió y no queda stock. Quítalo del carrito.`
      : `De "${nombre}" solo quedan ${quedan} y se pidieron ${pedidos}. Baja la cantidad.`;
  }

  if (/no pertenece al evento/i.test(msg)) {
    return "Un producto del carrito no es de este espacio. Recarga la página y vuelve a armar la venta.";
  }
  if (/Producto no encontrado/i.test(msg)) {
    return "Un producto del carrito ya no existe (pudo haberse borrado). Recarga la página.";
  }
  if (/Descuento inválido|Promoción inválida/i.test(msg)) {
    return "La promoción de un producto ya no existe o cambió. Recarga la página y vuelve a armar la venta.";
  }
  // Reglas de los cortes: el mensaje de la base ya es claro
  const corte = msg.match(
    /(La venta ya está en otro corte|Venta cerrada en un corte: registra un ajuste|La venta está en un corte y no se puede borrar|La liquidación ya tiene pagos o se sumó a otro corte|El saldo ya se sumó a otro corte|La marca debe este saldo: queda para el siguiente corte|Las marcas de este pop-up ya se pagaron fuera de la app|Los cortes de la Vitrina empiezan en diciembre de 2026|Ese mes todavía no empieza|Monto de ajuste inválido|El monto del pago debe ser mayor a cero|La fecha del pago no puede ser futura|Elige qué liquidaciones cubre el pago|La liquidación no es de esta marca|El saldo de esa liquidación ya se sumó a otro corte|El pago supera lo que falta pagar de la liquidación|El reparto del pago no suma el monto del pago|Escribe el motivo de la anulación|El pago ya estaba anulado|La liquidación tiene pagos registrados \(aunque estén anulados\): no se puede deshacer|El pago supera lo que falta pagar del gasto)/
  );
  if (corte) return `${corte[1]}.`;
  if (code === "42501" || /no autorizado|sin permisos|permission denied|row-level security/i.test(msg)) {
    return "Tu cuenta no tiene permiso para hacer esto. Pide ayuda a una admin.";
  }
  if (code === "PGRST301" || /jwt expired|invalid jwt|refresh token/i.test(msg)) {
    return "Tu sesión expiró. Vuelve a iniciar sesión.";
  }
  if (/vendidos_lte_cantidad/.test(msg)) {
    return "La cantidad no puede ser menor que las unidades ya vendidas.";
  }
  if (code === "23505") return "Ya existe un registro con esos datos.";
  if (code === "23503") {
    return "No se puede borrar porque tiene ventas u otros datos asociados.";
  }
  if (code === "23514") {
    return "Algún valor no es válido (por ejemplo, un precio en cero o un número negativo).";
  }
  if (code === "22P02" || code === "22003") return "Algún dato tiene un formato inválido.";

  return GENERICO;
}
