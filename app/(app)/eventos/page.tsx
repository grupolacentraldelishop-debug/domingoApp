import Link from "next/link";
import { Plus, MapPin, Calendar, Store } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/ui/Header";
import { getPerfil } from "@/lib/perfil";
import { rangoFechas } from "@/lib/espacios";

const ESTADO_BADGE: Record<string, string> = {
  planeacion: "bg-cream-200 text-ink-muted",
  en_curso: "bg-rose-100 text-rose-700",
  cerrado: "bg-line text-ink-muted",
};

const ESTADO_LABEL: Record<string, string> = {
  planeacion: "Planeación",
  en_curso: "En curso",
  cerrado: "Cerrado",
};

type Espacio = {
  id: string;
  nombre: string;
  tipo: string;
  fecha_inicio: string;
  fecha_fin: string | null;
  lugar: string | null;
  estado: string;
};

export default async function EventosPage() {
  const supabase = createClient();
  const perfil = await getPerfil();
  const esAdmin = perfil?.rol === "admin";

  const { data } = await supabase
    .from("eventos")
    .select("id, nombre, tipo, fecha_inicio, fecha_fin, lugar, estado")
    .order("fecha_inicio", { ascending: false });

  const espacios = data ?? [];
  const vitrinas = espacios.filter((e) => e.tipo === "vitrina");
  const eventos = espacios.filter((e) => e.tipo !== "vitrina");

  return (
    <>
      <Header />
      <main className="max-w-5xl mx-auto px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h1 className="text-2xl">Espacios de venta</h1>
            <p className="text-sm text-ink-muted">La Vitrina y los eventos de Dominga</p>
          </div>
          {esAdmin && (
            <Link href="/eventos/nuevo" className="btn-primary">
              <Plus className="w-4 h-4" aria-hidden />
              Nuevo espacio
            </Link>
          )}
        </div>

        {espacios.length === 0 ? (
          <div className="card text-center py-12">
            <p className="text-ink-muted mb-4">Aún no hay espacios de venta.</p>
            {esAdmin && (
              <Link href="/eventos/nuevo" className="btn-primary inline-flex">
                <Plus className="w-4 h-4" aria-hidden />
                Crear el primero
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            {vitrinas.length > 0 && <Seccion titulo="Vitrina" espacios={vitrinas} />}
            {eventos.length > 0 && <Seccion titulo="Eventos" espacios={eventos} />}
          </div>
        )}
      </main>
    </>
  );
}

function Seccion({ titulo, espacios }: { titulo: string; espacios: Espacio[] }) {
  const id = `seccion-${titulo.toLowerCase()}`;
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="text-sm font-sans font-semibold uppercase tracking-wide text-ink-muted mb-3">
        {titulo}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {espacios.map((e) => (
          <li key={e.id}>
            <Link
              href={`/eventos/${e.id}`}
              className="card block hover:border-rose-300 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg">{e.nombre}</h3>
                {e.tipo === "vitrina" ? (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 inline-flex items-center gap-1 shrink-0">
                    <Store className="w-3 h-3" aria-hidden /> Vitrina
                  </span>
                ) : (
                  <span className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${ESTADO_BADGE[e.estado] ?? ""}`}>
                    {ESTADO_LABEL[e.estado] ?? e.estado}
                  </span>
                )}
              </div>
              <div className="mt-2 space-y-1 text-sm text-ink-muted">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" aria-hidden />
                  {rangoFechas(e.tipo, e.fecha_inicio, e.fecha_fin)}
                </div>
                {e.lugar && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" aria-hidden />
                    {e.lugar}
                  </div>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
