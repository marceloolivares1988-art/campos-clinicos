import { exigir } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NOMBRE_ROL } from "@/lib/permisos";
import { Cabecera } from "@/components/Cabecera";
import { NuevoUsuario } from "./NuevoUsuario";
import { quitarAcceso } from "./acciones";

export default async function Configuracion() {
  const ctx = await exigir("configuracion");
  const ms = await prisma.membresia.findMany({
    where: { prestadorId: ctx.prestador.id, activo: true },
    include: { usuario: { select: { nombre: true, email: true } } },
    orderBy: [{ rol: "asc" }, { usuario: { nombre: "asc" } }],
  });
  return (
    <>
      <Cabecera icono="gear" titulo="Configuración" bajada={`Personas con acceso a ${ctx.prestador.nombre}`} />
      <div className="tw">
        <table>
          <thead><tr><th>Persona</th><th>Rol</th><th></th></tr></thead>
          <tbody>
            {ms.map((m) => (
              <tr key={m.id}>
                <td><b style={{ fontWeight: 500 }}>{m.usuario.nombre}</b><span className="sm2">{m.usuario.email}</span></td>
                <td><span className="pill p-blue">{NOMBRE_ROL[m.rol]}</span></td>
                <td style={{ textAlign: "right" }}>
                  {m.id !== ctx.membresiaId && (
                    <form action={quitarAcceso}><input type="hidden" name="id" value={m.id} /><button className="btn sm">Quitar acceso</button></form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <NuevoUsuario />
    </>
  );
}
