import { registrarBoleta } from "@/app/actions/ventas";
import { reportarError } from "@/app/actions/registro";
import { actualizarVenta, conTimeout, leerCola, quitarVenta } from "@/lib/cola-ventas";

let enCurso: Promise<number> | null = null;

// Envía en orden las ventas pendientes. Se detiene en el primer fallo de
// conexión (no tiene sentido seguir sin internet). Devuelve cuántas se enviaron.
export function sincronizarVentas(): Promise<number> {
  if (enCurso) return enCurso;
  enCurso = (async () => {
    let enviadas = 0;
    for (const v of leerCola()) {
      if (v.estado !== "pendiente") continue;
      try {
        const r = await conTimeout(registrarBoleta(v.args), 20_000);
        if ("success" in r) {
          quitarVenta(v.id);
          enviadas++;
          continue;
        }
        if (r.reintentable) {
          actualizarVenta(v.id, { intentos: v.intentos + 1, mensaje: r.error });
          break;
        }
        actualizarVenta(v.id, { estado: "revisar", intentos: v.intentos + 1, mensaje: r.error });
        reportarError({
          origen: "venta sin conexión por revisar",
          mensaje: r.error,
          eventoId: v.eventoId,
          detalle: { boletaId: v.id, creadaAt: v.creadaAt, resumen: v.resumen },
        }).catch(() => {});
      } catch {
        actualizarVenta(v.id, { intentos: v.intentos + 1, mensaje: "Sin conexión" });
        break;
      }
    }
    return enviadas;
  })().finally(() => {
    enCurso = null;
  });
  return enCurso;
}
