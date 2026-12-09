import Image from "next/image";
import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getPerfil } from "@/lib/perfil";
import { signOut } from "@/app/actions/auth";
import { SincronizadorVentas } from "@/components/ventas/SincronizadorVentas";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    // Trigger falló: crear manualmente para no dejar al usuario en limbo (queda pendiente)
    await supabase.from("profiles").insert({
      id: user.id,
      email: user.email ?? "",
      nombre: (user.user_metadata?.nombre as string) ?? user.email?.split("@")[0] ?? "Usuario",
    });
  }

  const perfil = await getPerfil();
  if (perfil?.rol === "pendiente") return <CuentaPendiente email={perfil.email} />;

  return (
    <>
      {children}
      <SincronizadorVentas />
    </>
  );
}

function CuentaPendiente({ email }: { email: string }) {
  return (
    <main className="min-h-dvh flex items-center justify-center px-5 py-10 bg-cream-100">
      <div className="w-full max-w-sm text-center">
        <Image
          src="/brand/logo-vertical.png"
          alt="Dominga Diseño Local"
          width={480}
          height={554}
          className="w-24 h-auto mx-auto mb-6"
        />
        <div className="card space-y-3">
          <Clock className="w-8 h-8 mx-auto text-rose-700" aria-hidden />
          <h1 className="text-xl">Tu cuenta está en revisión</h1>
          <p className="text-sm text-ink-muted">
            Ya creaste tu cuenta con <strong className="text-ink">{email}</strong>. Pídele a Dome o
            a una admin que te dé acceso desde la sección Equipo. Cuando lo hagan, recarga esta página.
          </p>
          <form action={signOut}>
            <button type="submit" className="btn-secondary w-full">
              Cerrar sesión
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
