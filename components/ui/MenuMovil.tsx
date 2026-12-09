"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/** <details> que se cierra al cambiar de página o al tocar fuera */
export function MenuMovil({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [pathname]);

  useEffect(() => {
    function fuera(e: PointerEvent) {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    }
    document.addEventListener("pointerdown", fuera);
    return () => document.removeEventListener("pointerdown", fuera);
  }, []);

  return (
    <details ref={ref} className={className}>
      {children}
    </details>
  );
}
