import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/ui/Header";
import { getPerfil } from "@/lib/perfil";
import { LimpiarRegistro } from "@/components/registro/LimpiarRegistro";
import { formatDateTime } from "@/lib/utils";

const MAX = 200;

export default async function RegistroTecnicoPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") redirect("/eventos");

  const supabase = createClient();
  const limite = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [{ data, error }, { count: antiguos }] = await Promise.all([
    supabase
      .from("registro_errores")
      .select("id, created_at, origen, mensaje, detalle, ruta, profiles(nombre), eventos(nombre)")
      .order("created_at", { ascending: false })
      .limit(MAX),
    supabase.from("registro_errores").select("id", { count: "exact", head: true }).lt("created_at", limite),
  ]);

  const registros = (data ?? []) as unknown as {
    id: string;
    created_at: string;
    origen: string;
    mensaje: string;
    detalle: unknown;
    ruta: string | null;
    profiles: { nombre: string } | null;
    eventos: { nombre: string } | null;
  }[];

  return (
    <>
      <Header />
      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <div>
          <Link
            href="/equipo"
            className="inline-flex items-center gap-1 min-h-touch text-sm text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden />
            Equipo
          </Link>
          <h1 className="text-2xl mb-1">Registro técnico</h1>
          <p className="text-sm text-ink-muted">
            Errores que vio alguien del equipo, con el detalle técnico. Sirve para saber qué falló, a quién y
            cuándo. Las ventas que quedaron por revisar en un celular también aparecen aquí.
          </p>
        </div>

        <LimpiarRegistro antiguos={antiguos ?? 0} />

        {error ? (
          <p className="alert-error" role="alert">
            No se pudo cargar el registro. Recarga la página.
          </p>
        ) : registros.length === 0 ? (
          <div className="text-center py-10 text-ink-muted">
            <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-700" aria-hidden />
            <p className="text-sm">No hay errores registrados.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {registros.map((r) => (
              <li key={r.id} className="card text-sm space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="font-semibold">{r.origen}</p>
                  <p className="text-xs text-ink-muted">{formatDateTime(r.created_at)}</p>
                </div>
                <p className="text-ink-muted">
                  {r.profiles?.nombre ?? "Usuaria desconocida"}
                  {r.eventos?.nombre && <> · {r.eventos.nombre}</>}
                  {r.ruta && <> · {r.ruta}</>}
                </p>
                <p className="break-words">{r.mensaje}</p>
                {r.detalle != null && (
                  <details>
                    <summary className="cursor-pointer min-h-touch flex items-center text-peri-700 font-medium">
                      Detalle técnico
                    </summary>
                    <pre className="mt-1 max-h-60 overflow-auto rounded bg-cream-100 p-2 text-xs whitespace-pre-wrap break-all">
                      {JSON.stringify(r.detalle, null, 2)}
                    </pre>
                  </details>
                )}
              </li>
            ))}
          </ul>
        )}
        {registros.length === MAX && (
          <p className="text-sm text-ink-muted text-center">Se muestran los {MAX} más recientes.</p>
        )}
      </main>
    </>
  );
}
