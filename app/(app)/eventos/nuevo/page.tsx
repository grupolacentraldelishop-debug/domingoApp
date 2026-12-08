import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Header } from "@/components/ui/Header";
import { EventoForm } from "@/components/eventos/EventoForm";
import { getPerfil } from "@/lib/perfil";

export default async function NuevoEventoPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") redirect("/eventos");

  return (
    <>
      <Header />
      <main className="max-w-xl mx-auto px-4 py-6">
        <Link
          href="/eventos"
          className="inline-flex items-center gap-1 min-h-touch text-sm text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden />
          Volver
        </Link>
        <h1 className="text-2xl mb-1">Nuevo espacio de venta</h1>
        <p className="text-sm text-ink-muted mb-5">
          Cada espacio tiene sus propias marcas, productos y reportes. En los eventos también se
          pueden vender productos de la Vitrina.
        </p>
        <EventoForm />
      </main>
    </>
  );
}
