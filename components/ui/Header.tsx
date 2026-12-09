import Image from "next/image";
import Link from "next/link";
import { LogOut, Menu, Receipt, Tags, Users, Wallet } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { getPerfil } from "@/lib/perfil";
import { MenuMovil } from "./MenuMovil";

const ADMIN_LINKS = [
  { href: "/cuentas", label: "Cuentas", Icon: Wallet },
  { href: "/marcas", label: "Marcas", Icon: Tags },
  { href: "/gastos", label: "Gastos", Icon: Receipt },
  { href: "/equipo", label: "Equipo", Icon: Users },
];

export async function Header({ rightSlot }: { rightSlot?: React.ReactNode }) {
  const perfil = await getPerfil();
  const esAdmin = perfil?.rol === "admin";
  return (
    <header className="sticky top-0 z-30 bg-cream-300 border-b border-line">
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

        {/* Computadora: un ícono por sección */}
        <div className="hidden sm:flex items-center gap-2">
          {esAdmin &&
            ADMIN_LINKS.map(({ href, label, Icon }) => (
              <Link key={href} href={href} className="btn-icon" aria-label={label} title={label}>
                <Icon className="w-5 h-5" />
              </Link>
            ))}
          <form action={signOut}>
            <button type="submit" aria-label="Cerrar sesión" title="Cerrar sesión" className="btn-icon">
              <LogOut className="w-5 h-5" />
            </button>
          </form>
        </div>

        {/* Celular: todo en un menú para dejar espacio al selector de espacio */}
        <MenuMovil className="sm:hidden relative">
          <summary className="btn-icon list-none cursor-pointer [&::-webkit-details-marker]:hidden" aria-label="Menú">
            <Menu className="w-5 h-5" />
          </summary>
          <nav
            aria-label="Menú"
            className="absolute right-0 top-full mt-1 w-56 rounded-lg border border-line bg-white shadow-lg py-1 z-40"
          >
            {perfil?.nombre && <p className="px-4 py-2 text-xs text-ink-muted border-b border-line">{perfil.nombre}</p>}
            {esAdmin &&
              ADMIN_LINKS.map(({ href, label, Icon }) => (
                <Link key={href} href={href} className="flex items-center gap-3 px-4 min-h-touch text-sm hover:bg-cream-50">
                  <Icon className="w-5 h-5 text-ink-muted" aria-hidden />
                  {label}
                </Link>
              ))}
            <form action={signOut}>
              <button type="submit" className="w-full flex items-center gap-3 px-4 min-h-touch text-sm hover:bg-cream-50">
                <LogOut className="w-5 h-5 text-ink-muted" aria-hidden />
                Cerrar sesión
              </button>
            </form>
          </nav>
        </MenuMovil>
      </div>
    </header>
  );
}
