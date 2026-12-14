import Link from "next/link";
import { conPrestador, prisma } from "@/lib/db";
import { Cabecera } from "@/components/Cabecera";

const ESTADO: Record<string, [string, string]> = {
  ACTIVO: ["Activo", "p-green"],
  EN_IMPLEMENTACION: ["En implementación", "p-amber"],
  SUSPENDIDO: ["Suspendido", "p-grey"],
};

export default async function Admin() {
  const ps = await prisma.prestador.findMany({ orderBy: { nombre: "asc" }, include: { _count: { select: { membresias: { where: { activo: true } } } } } });
  // Cada conteo corre aislado en su prestador: Admin Ranvi tampoco mezcla datos.
  const alumnos = await Promise.all(ps.map((p) => conPrestador(p.id, (tx) => tx.alumno.count())));
  return (
    <>
      <Cabecera icono="shield" titulo="Prestadores de la plataforma" bajada="Cada prestador tiene sus datos separados. Nadie de un prestador ve los de otro.">
        <Link className="btn pri" href="/admin/nuevo">+ Nuevo prestador</Link>
      </Cabecera>
      <div className="kpis">
        <div className="kpi"><p>Prestadores</p><strong>{ps.length}</strong><small>{ps.filter((p) => p.estado === "ACTIVO").length} activos</small></div>
        <div className="kpi"><p>Alumnos registrados</p><strong className="b">{alumnos.reduce((a, b) => a + b, 0)}</strong><small>En todos los prestadores</small></div>
        <div className="kpi"><p>Usuarios</p><strong>{ps.reduce((a, p) => a + p._count.membresias, 0)}</strong><small>Accesos activos</small></div>
      </div>
      <div className="tw">
        <table>
          <thead><tr><th>Prestador</th><th>Dirección de acceso</th><th>Alumnos</th><th>Usuarios</th><th>Estado</th></tr></thead>
          <tbody>
            {ps.map((p, i) => (
              <tr key={p.id}>
                <td><b style={{ fontWeight: 500 }}>{p.nombre}</b><span className="sm2">{p.tipo}</span></td>
                <td><code>{p.slug}.camposclinicos.cl</code></td>
                <td>{alumnos[i]}</td>
                <td>{p._count.membresias}</td>
                <td><span className={`pill ${ESTADO[p.estado][1]}`}>{ESTADO[p.estado][0]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
