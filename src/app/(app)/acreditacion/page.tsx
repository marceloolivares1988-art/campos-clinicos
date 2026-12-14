import Link from "next/link";
import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { Cabecera } from "@/components/Cabecera";
import { calcularDp42, nombrePeriodo, NOMBRE_EM, periodoActual, periodosRecientes, rangoPeriodo, UMBRAL, type EstadoPunto } from "@/lib/dp42";
import { fecha, fechaHora } from "@/lib/formato";

const COLOR: Record<EstadoPunto, string> = { Cumple: "p-green", "En riesgo": "p-amber", "No cumple": "p-red", "No aplica": "p-grey" };

export default async function Acreditacion({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const ctx = await exigir("acreditacion");
  const q = (await searchParams).periodo ?? "";
  const periodo = rangoPeriodo(q) ? q : periodoActual();
  const rep = await conPrestador(ctx.prestador.id, (tx) => calcularDp42(tx, periodo));
  const g = rep.global;
  const conAlumnos = rep.puntos.filter((p) => p.estado !== "No aplica");
  return (
    <>
      <Cabecera icono="shield" titulo="Reporte de cumplimiento DP 4.2" bajada={`Cumplimiento por punto de verificación contra el umbral de ${UMBRAL} %. Período ${nombrePeriodo(periodo)}.`}>
        <a className="btn pri" href={`/acreditacion/pdf?periodo=${periodo}`} target="_blank" rel="noopener">Exportar PDF para la visita</a>
      </Cabecera>
      <form className="tools" method="get">
        <label>Período <select className="f" name="periodo" defaultValue={periodo} style={{ width: "auto", display: "inline-block" }}>{periodosRecientes().map((p) => <option key={p} value={p}>{nombrePeriodo(p)}</option>)}</select></label>
        <button className="btn">Ver</button>
        <span className="note">Datos al {fechaHora(rep.corte)} · Solo cuentan los servicios marcados como punto de verificación.</span>
      </form>
      {g.aplicables > 0 ? (
        <div className={g.cumple ? "info" : "bad"} style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap", marginBottom: 16, fontSize: 14 }}>
          <strong style={{ fontSize: 30, lineHeight: 1 }}>{g.pc} %</strong>
          <div style={{ flex: "1 1 280px" }}><b>{g.cumple ? "El prestador cumple la DP 4.2" : "El prestador NO cumple la DP 4.2"}</b> en este período ({g.cumplen} de {g.aplicables} elementos medibles, umbral {UMBRAL} %).</div>
        </div>
      ) : <div className="info" style={{ marginBottom: 16 }}>No hay alumnos rotando en los puntos de verificación durante este período, así que no hay nada que medir todavía.</div>}
      <div className="tw">
        <table>
          <thead><tr><th>Punto de verificación</th>{NOMBRE_EM.map((e) => <th key={e} style={{ whiteSpace: "normal", minWidth: 130 }}>{e}</th>)}<th>Cumplimiento</th><th>Resultado</th></tr></thead>
          <tbody>
            {rep.puntos.map((p) => (
              <tr key={p.id}>
                <td><b style={{ fontWeight: 500 }}>{p.nombre}</b><span className="sm2">{p.alumnos ? `${p.alumnos} alumno${p.alumnos === 1 ? "" : "s"}` : "Sin alumnos en el período"}</span></td>
                {p.em.map((e, i) => (
                  <td key={i} title={e.detalle}>
                    {e.ok === null ? <span className="pill p-grey">No aplica</span> : e.ok ? <span className="pill p-green">✓ Cumple</span> : <span className="pill p-red">✗ No cumple</span>}
                    {e.ok !== null && <span className="sm2">{e.detalle}</span>}
                  </td>
                ))}
                <td style={{ whiteSpace: "nowrap" }}>{p.estado === "No aplica" ? "—" : <><span className="bar"><i style={{ width: `${p.pc}%`, background: p.pc >= UMBRAL ? "var(--green)" : "var(--red)" }} /><u style={{ left: `${UMBRAL}%` }} /></span> {p.pc} %</>}</td>
                <td><span className={`pill ${COLOR[p.estado]}`}>{p.estado}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(rep.sinActividades.length > 0 || rep.sinNivel.length > 0) && (
        <div className="warn" style={{ marginTop: 16 }}>
          {rep.sinActividades.length > 0 && <p style={{ margin: 0 }}><b>Falta el listado de actividades</b> de {rep.sinActividades.map((g) => `${g.carrera} · ${g.nivel}`).join(", ")}.</p>}
          {rep.sinNivel.length > 0 && <p style={{ margin: "6px 0 0" }}><b>{rep.sinNivel.length} actividades sin nivel de supervisión.</b></p>}
          {ctx.rol === "CALIDAD" && <p style={{ margin: "8px 0 0" }}><Link href="/requisitos#actividades">Definir actividades</Link></p>}
        </div>
      )}
      {conAlumnos.some((p) => p.vencimientos.length) && (
        <>
          <h2 style={{ marginTop: 22 }}>Evaluaciones periódicas (EM 4)</h2>
          <div className="tw"><table>
            <thead><tr><th>Alumno</th><th>Punto</th><th>Pauta</th><th>Próxima evaluación</th></tr></thead>
            <tbody>{conAlumnos.flatMap((p) => p.vencimientos.map((v) => ({ ...v, punto: p.nombre }))).sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(0, 30).map((v) => (
              <tr key={v.practicaId + v.punto}><td>{v.alumno}</td><td>{v.punto}</td><td>{v.pauta}</td><td>{v.vencida ? <span className="pill p-red">Vencida el {fecha(v.fecha)}</span> : fecha(v.fecha)}</td></tr>
            ))}</tbody>
          </table></div>
        </>
      )}
      <p className="sample">Cómo se mide: EM 1, cada carrera y nivel tiene su listado de actividades; EM 2, cada actividad tiene su nivel de supervisión; EM 3, hay pauta de supervisión para el punto y al menos el 90 % de la asistencia se valida dentro de 48 horas; EM 4, cada alumno tiene una evaluación cerrada cada 30 días. Dirección o gerencia mide solo los EM 1 y 2.</p>
    </>
  );
}
