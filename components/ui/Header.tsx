import Image from "next/image";
import Link from "next/link";
import { LogOut, Tags, Users } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { getPerfil } from "@/lib/perfil";

export async function Header({ rightSlot }: { rightSlot?: React.ReactNode }) {
  const perfil = await getPerfil();
  return (
    <header className="sticky top-0 z-30 bg-cream-50 border-b border-line">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center gap-2">
        <Link href="/eventos" className="shrink-0 rounded py-2" aria-label="Dominga, ir a espacios de venta">
          <Image
            src="/brand/logo-horizontal.png"
            alt=""
            width={560}
            height={91}
            priority
            className="h-5 sm:h-6 w-auto"
          />
        </Link>
        <div className="flex-1 min-w-0">{rightSlot}</div>
        <span className="hidden sm:inline text-sm text-ink-muted">{perfil?.nombre}</span>
        {perfil?.rol === "admin" && (
          <>
            <Link href="/marcas" className="btn-icon" aria-label="Marcas" title="Marcas">
              <Tags className="w-5 h-5" />
            </Link>
            <Link href="/equipo" className="btn-icon" aria-label="Equipo" title="Equipo">
              <Users className="w-5 h-5" />
            </Link>
          </>
        )}
        <form action={signOut}>
          <button type="submit" aria-label="Cerrar sesión" title="Cerrar sesión" className="btn-icon">
            <LogOut className="w-5 h-5" />
          </button>
        </form>
      </div>
    </header>
  );
}
