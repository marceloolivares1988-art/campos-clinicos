import { redirect } from "next/navigation";
import { contexto } from "@/lib/auth";
import { MENU, NOMBRE_ROL } from "@/lib/permisos";
import { Sidebar } from "@/components/Sidebar";
import { cambiarContexto, salir } from "../acciones";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await contexto();
  if (ctx.usuario.debeCambiarClave) redirect("/clave");
  const opciones = ctx.usuario.membresias.map((m) => ({
    id: m.id,
    etiqueta: ctx.usuario.membresias.filter((x) => x.prestadorId === m.prestadorId).length > 1
      ? `${m.prestador.nombre} · ${NOMBRE_ROL[m.rol]}`
      : m.prestador.nombre,
  }));
  return (
    <div className="app">
      <Sidebar
        menu={MENU[ctx.rol]}
        prestador={ctx.prestador.nombre}
        esPortal={ctx.rol === "INSTITUCION"}
        opciones={opciones}
        actual={ctx.membresiaId}
        usuario={ctx.usuario.nombre}
        rol={NOMBRE_ROL[ctx.rol]}
        esAdminRanvi={ctx.usuario.esAdminRanvi}
        cambiar={cambiarContexto}
        salir={salir}
      />
      <main>{children}</main>
    </div>
  );
}
