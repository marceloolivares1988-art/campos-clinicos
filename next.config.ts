import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Documentos de hasta 10 MB (ver src/lib/archivos.ts).
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
};

export default nextConfig;
