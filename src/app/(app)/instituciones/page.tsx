import Link from "next/link";
import { exigir } from "@/lib/auth";
import { conPrestador, prisma } from "@/lib/db";
import { estadoConvenio } from "@/lib/formato";
import { ocupacionCupos } from "@/lib/practicas";
import { Cabecera } from "@/components/Cabecera";

export default async function Instituciones() {
  const ctx = await exigir("instituciones");
  const { insts, cupos } = await conPrestador(ctx.prestador.id, async (tx) => ({
    insts: await tx.institucionEducacional.findMany({ include: { convenios: { orderBy: { termino: "desc" }, take: 1 }, _count: { select: { alumnos: true } } }, orderBy: { nombre: "asc" } }),
    cupos: await ocupacionCupos(tx),
  }));
  const coords = await prisma.membresia.findMany({ where: { prestadorId: ctx.prestador.id, rol: "INSTITUCION", activo: true }, include: { usuario: { select: { nombre: true } } } });
  return (
    <>
      <Cabecera icono="bld" titulo="Instituciones y convenios" bajada="Sin convenio vigente, la institución no puede inscribir alumnos ni entrar al portal.">
        {ctx.rol === "CALIDAD" && <Link className="btn pri" href="/instituciones/nueva">+ Nueva institución</Link>}
      </Cabecera>
      {insts.length === 0 ? <div className="card empty">Aún no hay instituciones. Crea la primera con “+ Nueva institución”.</div> : (
        <div className="tw">
          <table>
            <thead><tr><th>Institución</th><th>Carreras</th><th>Vigencia del convenio</th><th>Estado</th><th>Cupos asignados</th><th>Coordinador</th><th>Acceso al portal</th></tr></thead>
            <tbody>
              {insts.map((i) => {
                const conv = i.convenios[0];
                const e = estadoConvenio(conv);
                const cap = cupos.filter((c) => c.instituciones.some((x) => x.institucionId === i.id)).reduce((a, c) => a + c.capacidad, 0);
                const co = coords.filter((c) => c.institucionId === i.id);
                return (
                  <tr key={i.id}>
                    <td><Link href={`/instituciones/${i.id}`} style={{ fontWeight: 500, color: "inherit" }}>{i.nombre}</Link><span className="sm2">{i.tipo}</span></td>
                    <td>{i.carreras.join(", ") || "—"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{conv ? `${conv.inicio.toISOString().slice(0, 10).split("-").reverse().join("-")} al ${conv.termino.toISOString().slice(0, 10).split("-").reverse().join("-")}` : "—"}</td>
                    <td><span className={`pill ${e.clase}`}>{e.texto}</span></td>
                    <td>{i._count.alumnos} alumnos · {cap} cupos</td>
                    <td>{co.map((c) => c.usuario.nombre).join(", ") || "—"}</td>
                    <td><span className={`pill ${e.vigente && co.length ? "p-green" : "p-grey"}`}>{e.vigente && co.length ? "Activo" : "Bloqueado"}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
