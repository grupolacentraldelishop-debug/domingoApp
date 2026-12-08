import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { getPerfil } from "@/lib/perfil";
import { createClient } from "@/lib/supabase/server";
import { cargarPromos } from "@/lib/promociones";
import { PromocionesClient } from "@/components/promociones/PromocionesClient";

export default async function PromocionesPage({ params }: { params: { id: string } }) {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") redirect(`/eventos/${params.id}/ventas`);
  const supabase = createClient();

  const { data: marcas } = await supabase
    .from("expositores")
    .select("id, nombre, productos(id, descripcion, codigo, pvp)")
    .eq("evento_id", params.id)
    .order("nombre");

  const lista = (marcas ?? []).map((m) => ({
    ...m,
    productos: [...m.productos].sort((a, b) => a.descripcion.localeCompare(b.descripcion)),
  }));
  const promos = await cargarPromos(supabase, lista.map((m) => m.id));

  return (
    <main className="max-w-5xl mx-auto px-4 py-6">
      <Link
        href={`/eventos/${params.id}/expositores`}
        className="inline-flex items-center gap-1 min-h-touch text-sm text-ink-muted hover:text-ink -mt-2"
      >
        <ChevronLeft className="w-4 h-4" aria-hidden />
        Marcas
      </Link>
      <div className="mb-6">
        <h1 className="text-2xl">Promociones</h1>
        <p className="text-sm text-ink-muted mt-0.5">
          Se aplican solas al armar la venta. La repartición con la marca se calcula sobre el precio con descuento.
        </p>
      </div>
      <PromocionesClient eventoId={params.id} marcas={lista} promos={promos} />
    </main>
  );
}
