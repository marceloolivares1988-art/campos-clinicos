import Link from "next/link";
import { conPrestador, prisma } from "@/lib/db";
import { Cabecera } from "@/components/Cabecera";
import { calcularDp42, periodoActual, UMBRAL } from "@/lib/dp42";

const ESTADO: Record<string, [string, string]> = {
  ACTIVO: ["Activo", "p-green"],
  EN_IMPLEMENTACION: ["En implementación", "p-amber"],
  SUSPENDIDO: ["Suspendido", "p-grey"],
};

export default async function Admin() {
  const ps = await prisma.prestador.findMany({ orderBy: { nombre: "asc" }, include: { _count: { select: { membresias: { where: { activo: true } } } } } });
  // Cada conteo corre aislado en su prestador: Admin Ranvi tampoco mezcla datos.
  const datos = await Promise.all(ps.map((p) => conPrestador(p.id, async (tx) => ({ alumnos: await tx.alumno.count(), dp: (await calcularDp42(tx, periodoActual())).global }), 20_000)));
  const alumnos = datos.map((x) => x.alumnos);
  return (
    <>
      <Cabecera icono="shield" titulo="Prestadores de la plataforma" bajada="Cada prestador tiene sus datos separados. Nadie de un prestador ve los de otro.">
        <Link className="btn pri" href="/admin/nuevo">+ Nuevo prestador</Link>
      </Cabecera>
      <div className="kpis">
        <div className="kpi"><p>Prestadores</p><strong>{ps.length}</strong><small>{ps.filter((p) => p.estado === "ACTIVO").length} activos</small></div>
        <div className="kpi"><p>Alumnos registrados</p><strong className="b">{alumnos.reduce((a, b) => a + b, 0)}</strong><small>En todos los prestadores</small></div>
        <div className="kpi"><p>Bajo el umbral DP 4.2</p><strong className="r">{datos.filter((x) => x.dp.aplicables && !x.dp.cumple).length}</strong><small>Prestadores con menos de {UMBRAL} %</small></div>
        <div className="kpi"><p>Usuarios</p><strong>{ps.reduce((a, p) => a + p._count.membresias, 0)}</strong><small>Accesos activos</small></div>
      </div>
      <div className="tw">
        <table>
          <thead><tr><th>Prestador</th><th>Dirección de acceso</th><th>Alumnos</th><th>Usuarios</th><th>Cumplimiento DP 4.2</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {ps.map((p, i) => (
              <tr key={p.id}>
                <td><b style={{ fontWeight: 500 }}>{p.nombre}</b><span className="sm2">{p.tipo}</span></td>
                <td><code>{p.slug}.camposclinicos.cl</code></td>
                <td>{alumnos[i]}</td>
                <td>{p._count.membresias}</td>
                <td style={{ whiteSpace: "nowrap" }}>{datos[i].dp.aplicables ? <><span className="bar"><i style={{ width: `${datos[i].dp.pc}%`, background: datos[i].dp.cumple ? "var(--green)" : "var(--red)" }} /><u style={{ left: `${UMBRAL}%` }} /></span> {datos[i].dp.pc} %</> : <span className="sm2" style={{ display: "inline" }}>Sin datos aún</span>}</td>
                <td><span className={`pill ${ESTADO[p.estado][1]}`}>{ESTADO[p.estado][0]}</span></td>
                <td><Link className="btn sm" href={`/admin/${p.id}`}>Administrar</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
