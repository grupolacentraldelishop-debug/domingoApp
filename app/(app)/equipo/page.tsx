import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ScrollText } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Header } from "@/components/ui/Header";
import { getPerfil } from "@/lib/perfil";
import { normalizarRol } from "@/lib/roles";
import { EquipoLista } from "@/components/equipo/EquipoLista";

export default async function EquipoPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "admin") redirect("/eventos");

  const supabase = createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, nombre, email, rol, created_at")
    .order("created_at");

  const miembros = (data ?? []).map((m) => ({
    ...m,
    rol: normalizarRol(m.rol),
  }));
  const pendientes = miembros.filter((m) => m.rol === "pendiente").length;

  return (
    <>
      <Header />
      <main className="max-w-2xl mx-auto px-4 py-6">
        <Link
          href="/eventos"
          className="inline-flex items-center gap-1 min-h-touch text-sm text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden />
          Volver
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <h1 className="text-2xl">Equipo</h1>
          <Link href="/equipo/registro" className="inline-flex items-center gap-1.5 min-h-touch text-sm font-medium text-peri-700 hover:underline">
            <ScrollText className="w-4 h-4" aria-hidden />
            Registro técnico
          </Link>
        </div>
        <p className="text-sm text-ink-muted mb-5">
          Quien crea una cuenta queda sin acceso hasta que le asignes un rol.
          {pendientes > 0 && (
            <strong className="text-rose-700">
              {" "}
              {pendientes} {pendientes === 1 ? "cuenta espera" : "cuentas esperan"} acceso.
            </strong>
          )}
        </p>

        <dl className="card mb-5 text-sm space-y-2">
          <div>
            <dt className="font-semibold inline">Admin: </dt>
            <dd className="inline text-ink-muted">
              ve y administra todos los espacios, marcas, inventario, reportes, gastos y el equipo.
            </dd>
          </div>
          <div>
            <dt className="font-semibold inline">Vendedora: </dt>
            <dd className="inline text-ink-muted">
              vende y anula en todos los espacios y ve los reportes. No edita marcas ni inventario
              y no ve gastos.
            </dd>
          </div>
          <div>
            <dt className="font-semibold inline">Sin acceso: </dt>
            <dd className="inline text-ink-muted">la cuenta existe pero no ve nada.</dd>
          </div>
        </dl>

        <EquipoLista miembros={miembros} miId={perfil.id} />
      </main>
    </>
  );
}
