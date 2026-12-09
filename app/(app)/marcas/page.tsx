import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/ui/Header";
import { getPerfil } from "@/lib/perfil";
import { MarcasClient, type MarcaResumen } from "@/components/marcas/MarcasClient";

type Participacion = {
  id: string;
  eventos: { nombre: string; tipo: string; fecha_inicio: string } | null;
};

export default async function MarcasPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") redirect("/eventos");
  const supabase = createClient();

  const [{ data: marcas }, { data: liquidaciones }] = await Promise.all([
    supabase
      .from("marcas")
      .select("id, nombre, es_dominga, expositores(id, eventos(nombre, tipo, fecha_inicio))")
      .order("nombre"),
    supabase.from("liquidacion_marca").select("expositor_id, total_ventas"),
  ]);

  const vendidoPorExpositor = new Map(
    (liquidaciones ?? []).map((l) => [l.expositor_id ?? "", l.total_ventas ?? 0])
  );

  const lista: MarcaResumen[] = (marcas ?? []).map((m) => {
    const participaciones = ((m.expositores ?? []) as Participacion[])
      .filter((p) => p.eventos)
      .sort((a, b) => (b.eventos!.fecha_inicio > a.eventos!.fecha_inicio ? 1 : -1));
    return {
      id: m.id,
      nombre: m.nombre,
      propia: m.es_dominga,
      espacios: participaciones.map((p) => ({ nombre: p.eventos!.nombre, tipo: p.eventos!.tipo })),
      vendido:
        Math.round(participaciones.reduce((s, p) => s + (vendidoPorExpositor.get(p.id) ?? 0), 0) * 100) / 100,
    };
  });

  return (
    <>
      <Header />
      <main className="max-w-3xl mx-auto px-4 py-6">
        <Link
          href="/eventos"
          className="inline-flex items-center gap-1 min-h-touch text-sm text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden />
          Volver
        </Link>
        <h1 className="text-2xl">Marcas</h1>
        <p className="text-sm text-ink-muted mt-0.5 mb-5">
          Una ficha por marca, con todo lo que vendió en la Vitrina y en cada pop-up.
        </p>
        <MarcasClient marcas={lista} />
      </main>
    </>
  );
}
