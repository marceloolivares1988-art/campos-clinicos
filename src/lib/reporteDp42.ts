import "server-only";
import type { Tx } from "./db";
import { crearPdf } from "./pdf";
import { calcularDp42, CORTO_EM, nombrePeriodo, NOMBRE_EM, UMBRAL, type Reporte } from "./dp42";
import { fechaHora } from "./formato";

const celda = (ok: boolean | null) => (ok === null ? "No aplica" : ok ? "Cumple" : "No cumple");

/** PDF del reporte DP 4.2 para la carpeta de acreditación: resumen, detalle por punto y listado de actividades. */
export async function pdfDp42(tx: Tx, o: { prestador: string; periodo: string; generadoPor: string; rep?: Reporte }) {
  const rep = o.rep ?? (await calcularDp42(tx, o.periodo));
  const acts = await tx.actividadPermitida.findMany({ orderBy: [{ carrera: "asc" }, { nivel: "asc" }, { creadaEn: "asc" }] });
  const g = rep.global;
  return crearPdf({
    titulo: `Reporte de cumplimiento DP 4.2\nPeríodo ${nombrePeriodo(rep.periodo)}`,
    prestador: o.prestador,
    firma: `Generado por ${o.generadoPor} el ${fechaHora(new Date())}. Documento generado por el sistema de Campos Clínicos.`,
    bloques: [
      { p: g.aplicables
        ? `Cumplimiento global: ${g.pc} % (${g.cumplen} de ${g.aplicables} elementos medibles). Umbral exigido: ${UMBRAL} %. Resultado: ${g.cumple ? "CUMPLE" : "NO CUMPLE"}.`
        : "No hay alumnos rotando en los puntos de verificación durante este período." },
      { p: `Corte de los datos: ${fechaHora(rep.corte)}` },
      { p: `${NOMBRE_EM.join(". ")}.` },
      { tabla: [["Punto de verificación", ...CORTO_EM, "%", "Resultado"], ...rep.puntos.map((p) => [p.nombre, ...p.em.map((e) => celda(e.ok)), p.estado === "No aplica" ? "—" : `${p.pc} %`, p.estado])], anchos: [26, 11, 11, 11, 11, 8, 14] },
      { p: "Detalle por punto de verificación" },
      ...rep.puntos.filter((p) => p.estado !== "No aplica").map((p) => ({ p: `${p.nombre} (${p.alumnos} alumno${p.alumnos === 1 ? "" : "s"}): ${p.em.map((e, i) => `${CORTO_EM[i]}: ${e.detalle}`).join(". ")}.` })),
      { p: "Listado de actividades permitidas por carrera y nivel (EM 1 y 2)" },
      acts.length
        ? { tabla: [["Carrera · nivel", "Actividad", "Nivel de supervisión"], ...acts.map((a) => [`${a.carrera} · ${a.nivel}`, a.procedimiento, a.nivelSupervision])], anchos: [26, 44, 30] }
        : { p: "No hay actividades registradas." },
    ],
  });
}
