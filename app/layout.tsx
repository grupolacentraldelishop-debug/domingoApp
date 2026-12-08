import type { Metadata, Viewport } from "next";
import { Hepta_Slab, Work_Sans } from "next/font/google";
import "./globals.css";

// Tipografías del Manual de Marca con licencia libre: Hepta Slab para títulos,
// Work Sans para texto. Rebond Grotesque (la principal) es de pago y no tiene licencia web.
const display = Hepta_Slab({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-display",
  display: "swap",
});

const sans = Work_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Dominga",
  description: "Ventas, inventario y liquidaciones de Dominga Diseño Local",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Dominga",
  },
  icons: {
    icon: "/favicon-32.png",
    apple: "/apple-touch-icon.png",
  },
};

// Sin maximumScale: bloquear el zoom impide ampliar el texto (WCAG 1.4.4)
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#FCF8F5",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className={`${display.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
