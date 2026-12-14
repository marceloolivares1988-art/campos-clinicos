import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Campos Clínicos · CleverSalud",
  description: "Coordinación docente y gestión de campos clínicos",
  icons: { icon: "/logo-icono.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CL">
      <body>{children}</body>
    </html>
  );
}
