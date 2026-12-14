import Link from "next/link";
import { conPrestador } from "@/lib/db";
import { ESTADO_PRACTICA, fecha } from "@/lib/formato";
import { portal } from "@/lib/portal";
import { Cabecera } from "@/components/Cabecera";

export default async function MisAlumnos() {
  const { ctx, ins, conv } = await portal("portal-alumnos");
  const { practicas, servicios } = await conPrestador(ctx.prestador.id, async (tx) => ({
    practicas: await tx.practica.findMany({
      where: { alumno: { institucionId: ins.id } },
      include: { alumno: true, documentos: { where: { vigente: true }, select: { estado: true } } },
      orderBy: { alumno: { nombre: "asc" } },
    }),
    servicios: new Map((await tx.servicio.findMany()).map((s) => [s.id, s.nombre])),
  }));
  const rech = practicas.filter((p) => p.documentos.some((d) => d.estado === "RECHAZADO")).length;
  return (
    <>
      <Cabecera icono="users" titulo="Mis alumnos" bajada={`${ins.nombre} · convenio con ${ctx.prestador.nombre}`}>
        {conv.vigente && <Link className="btn pri" href="/portal-inscribir">+ Inscribir alumno</Link>}
      </Cabecera>
      {!conv.vigente && <div className="bad" style={{ marginBottom: 14 }}>El convenio no está vigente ({conv.texto.toLowerCase()}). Puedes ver a tus alumnos, pero no inscribir nuevos. Contacta al Departamento de Calidad de {ctx.prestador.nombre}.</div>}
      {rech > 0 && <div className="warn" style={{ marginBottom: 14 }}>{rech} alumno{rech > 1 ? "s tienen" : " tiene"} documentos rechazados. Entra a su ficha para ver qué corregir.</div>}
      <div className="tw">
        <table>
          <thead><tr><th>Alumno</th><th>Carrera · nivel</th><th>Servicio</th><th>Período</th><th>Documentos</th><th>Estado</th></tr></thead>
          <tbody>
            {practicas.length === 0 && <tr><td colSpan={6} className="empty" style={{ padding: 30 }}>Aún no inscribes alumnos.</td></tr>}
            {practicas.map((p) => {
              const ok = p.documentos.filter((d) => d.estado === "APROBADO").length;
              const malos = p.documentos.filter((d) => d.estado === "RECHAZADO").length;
              return (
                <tr key={p.id}>
                  <td><Link href={`/portal-alumnos/${p.alumno.id}`} style={{ fontWeight: 500, color: "inherit" }}>{p.alumno.nombre}</Link><span className="sm2">{p.alumno.rut}</span></td>
                  <td>{p.alumno.carrera}<span className="sm2">{p.alumno.nivel}</span></td>
                  <td>{p.servicios.map((s) => servicios.get(s)).join(", ")}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{fecha(p.inicio)} al {fecha(p.termino)}</td>
                  <td>{ok} aprobados{malos ? <span className="sm2" style={{ color: "#b42318" }}>{malos} rechazado{malos > 1 ? "s" : ""}</span> : null}</td>
                  <td><span className={`pill ${ESTADO_PRACTICA[p.estado][1]}`}>{ESTADO_PRACTICA[p.estado][0]}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
