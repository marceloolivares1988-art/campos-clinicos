import type { NextConfig } from "next";

const seguridad = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // Imagen de Docker liviana (ver Dockerfile).
  output: "standalone",
  poweredByHeader: false,
  // Documentos de hasta 10 MB (ver src/lib/archivos.ts).
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
  async headers() {
    return [{ source: "/(.*)", headers: seguridad }];
  },
};

export default nextConfig;
