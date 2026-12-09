import withPWA from "next-pwa";

const pwa = withPWA({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  skipWaiting: true,
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Fotos y PDFs de órdenes de ingreso; Vercel no acepta más de 4,5 MB por request
    serverActions: { bodySizeLimit: "4mb" },
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default pwa(nextConfig);
