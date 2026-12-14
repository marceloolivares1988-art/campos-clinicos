import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import Link from "next/link";
import { Cabecera } from "@/components/Cabecera";
import { calcularDp42, periodoActual, UMBRAL } from "@/lib/dp42";
import { puede } from "@/lib/permisos";

export default async function Inicio() {
  const ctx = await exigir("inicio");
  const d = await conPrestador(ctx.prestador.id, async (tx) => {
    const hoy = new Date();
    const [inst, vigentes, alumnos, porEstado, asisPend, servicios] = await Promise.all([
      tx.institucionEducacional.count(),
      tx.convenio.count({ where: { inicio: { lte: hoy }, termino: { gte: hoy } } }),
      tx.alumno.count(),
      tx.practica.groupBy({ by: ["estado"], _count: true }),
      tx.asistencia.count({ where: { estado: "PENDIENTE" } }),
      tx.servicio.count({ where: { esPuntoVerificacion: true } }),
    ]);
    const n = (e: string) => porEstado.find((x) => x.estado === e)?._count ?? 0;
    const dp = ctx.rol === "CALIDAD" || ctx.rol === "DIRECCION" ? (await calcularDp42(tx, periodoActual())).global : null;
    return { inst, vigentes, alumnos, enPractica: n("EN_PRACTICA"), docPend: n("DOCUMENTACION_PENDIENTE"), asisPend, servicios, dp };
  });
  return (
    <>
      <Cabecera icono="home" titulo={`Hola, ${ctx.usuario.nombre.split(" ")[0]}`} bajada={`Resumen de ${ctx.prestador.nombre}`} />
      <div className="kpis">
        <div className="kpi"><p>Instituciones educacionales</p><strong>{d.inst}</strong><small>{d.vigentes} convenios vigentes</small></div>
        <div className="kpi"><p>Alumnos registrados</p><strong className="b">{d.alumnos}</strong><small>{d.enPractica} en práctica hoy</small></div>
        <div className="kpi"><p>Documentación pendiente</p><strong className={d.docPend ? "a" : ""}>{d.docPend}</strong><small>Prácticas esperando documentos</small></div>
        <div className="kpi"><p>Asistencia por validar</p><strong className={d.asisPend ? "r" : ""}>{d.asisPend}</strong><small>{d.servicios} puntos de verificación DP 4.2</small></div>
      </div>
      {d.dp && (
        <div className={d.dp.aplicables ? (d.dp.cumple ? "info" : "bad") : "info"} style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap", fontSize: 14 }}>
          <strong style={{ fontSize: 30, lineHeight: 1 }}>{d.dp.aplicables ? `${d.dp.pc} %` : "—"}</strong>
          <div style={{ flex: "1 1 260px" }}><b>Cumplimiento DP 4.2</b> · {d.dp.aplicables ? `${d.dp.cumplen} de ${d.dp.aplicables} elementos medibles (umbral ${UMBRAL} %): ${d.dp.cumple ? "cumple" : "no cumple"}.` : "aún no hay alumnos rotando en los puntos de verificación."}</div>
          {puede(ctx.rol, "acreditacion") && <Link className="btn" href="/acreditacion">Ver reporte</Link>}
        </div>
      )}
    </>
  );
}
