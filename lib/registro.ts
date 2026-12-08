import { createClient } from "@/lib/supabase/server";
import { mensajeAmigable, type ErrorLike } from "@/lib/errores";
import type { Json } from "@/lib/supabase/types";

interface Extra {
  eventoId?: string | null;
  ruta?: string | null;
  detalle?: Record<string, unknown>;
}

function aTexto(error: unknown): { mensaje: string; code: string | null } {
  if (error && typeof error === "object") {
    const e = error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };
    const partes = [e.message, e.details, e.hint].filter((x) => typeof x === "string" && x);
    return {
      mensaje: partes.join(" · ") || String(error),
      code: typeof e.code === "string" ? e.code : null,
    };
  }
  return { mensaje: String(error), code: null };
}

const esUuid = (v: string | null | undefined) => !!v && /^[0-9a-f-]{36}$/i.test(v);

// Guarda el detalle técnico para las admins. Nunca lanza: si falla el registro,
// no debe romper lo que la usuaria estaba haciendo.
export async function registrarError(origen: string, error: unknown, extra: Extra = {}) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { mensaje, code } = aTexto(error);
    await supabase.from("registro_errores").insert({
      origen: origen.slice(0, 100),
      mensaje: mensaje.slice(0, 2000),
      detalle: { code, ...extra.detalle } as Json,
      ruta: extra.ruta?.slice(0, 300) ?? null,
      evento_id: esUuid(extra.eventoId) ? extra.eventoId : null,
    });
  } catch {
    // sin registro, pero sin romper la acción
  }
}

// Registra el error y devuelve el mensaje claro para la pantalla
export async function fallo(origen: string, error: ErrorLike, extra: Extra = {}) {
  await registrarError(origen, error, extra);
  return { error: mensajeAmigable(error) };
}
