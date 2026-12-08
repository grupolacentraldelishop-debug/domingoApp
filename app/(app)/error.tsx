"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { reportarError } from "@/app/actions/registro";

// Pantalla para errores inesperados dentro de la app: mensaje claro para la
// usuaria y el detalle técnico al registro de las admins.
export default function ErrorApp({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [sinInternet, setSinInternet] = useState(false);

  useEffect(() => {
    setSinInternet(!navigator.onLine);
    const ruta = window.location.pathname;
    const eventoId = ruta.match(/^\/eventos\/([0-9a-f-]{36})/i)?.[1];
    reportarError({
      origen: "pantalla de error",
      mensaje: error.message || "Error sin mensaje",
      ruta,
      eventoId,
      detalle: { digest: error.digest ?? null, navegador: navigator.userAgent.slice(0, 200) },
    }).catch(() => {});
  }, [error]);

  return (
    <main className="max-w-md mx-auto px-4 py-16 text-center">
      <AlertTriangle className="w-10 h-10 text-rose-700 mx-auto mb-3" aria-hidden />
      <h1 className="text-2xl mb-2">Algo salió mal</h1>
      <p className="text-ink-muted mb-6">
        {sinInternet
          ? "Parece que no hay internet. Revisa la conexión y vuelve a intentar. Las ventas que hagas igual se guardan en el celular."
          : "No se pudo cargar esta pantalla. Vuelve a intentar; si sigue pasando, avisa a una admin. Ya quedó registrado."}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={reset} className="btn-primary">
          <RotateCcw size={16} aria-hidden />
          Volver a intentar
        </button>
        <Link href="/eventos" className="btn-secondary">
          Ir al inicio
        </Link>
      </div>
    </main>
  );
}
