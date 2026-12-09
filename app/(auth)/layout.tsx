import Image from "next/image";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-dvh flex items-center justify-center px-5 py-10 bg-cream-100">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <h1 className="sr-only">Dominga Diseño Local</h1>
          <Image
            src="/brand/logo-vertical.png"
            alt=""
            width={480}
            height={554}
            priority
            className="w-32 h-auto"
          />
          <p className="text-ink-muted text-sm mt-4">Ventas, inventario y liquidaciones</p>
        </div>
        {children}
      </div>
    </main>
  );
}
