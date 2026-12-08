import Image from "next/image";
import Link from "next/link";
import { signOut } from "@/app/actions/auth";
import { LogOut } from "lucide-react";

export function Header({
  userName,
  rightSlot,
}: {
  userName: string;
  rightSlot?: React.ReactNode;
}) {
  return (
    <header className="sticky top-0 z-30 bg-cream-50 border-b border-line">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center gap-3">
        <Link href="/eventos" className="shrink-0 rounded py-2" aria-label="Dominga, ir a eventos">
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
        <span className="hidden sm:inline text-sm text-ink-muted">{userName}</span>
        <form action={signOut}>
          <button type="submit" aria-label="Cerrar sesión" title="Cerrar sesión" className="btn-icon">
            <LogOut className="w-5 h-5" />
          </button>
        </form>
      </div>
    </header>
  );
}
