import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/ui/Header";
import { EventoSelector } from "@/components/ui/EventoSelector";
import { EventoNav } from "@/components/ui/EventoNav";
import { getPerfil } from "@/lib/perfil";

export default async function EventoLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { id: string };
}) {
  const supabase = createClient();
  const [perfil, { data: eventos }] = await Promise.all([
    getPerfil(),
    supabase
      .from("eventos")
      .select("id, nombre, tipo")
      .order("fecha_inicio", { ascending: false }),
  ]);

  const evento = (eventos ?? []).find((e) => e.id === params.id);
  if (!evento) notFound();

  return (
    <>
      <Header
        rightSlot={
          <EventoSelector
            eventos={eventos ?? []}
            activeId={evento.id}
            puedeCrear={perfil?.rol === "admin"}
          />
        }
      />
      <EventoNav eventoId={evento.id} esAdmin={perfil?.rol === "admin"} />
      {children}
    </>
  );
}
