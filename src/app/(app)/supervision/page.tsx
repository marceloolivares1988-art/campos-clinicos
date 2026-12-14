import Link from "next/link";
import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { ESTADO_PRACTICA, fecha } from "@/lib/formato";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { crearPauta } from "./acciones";

export default async function Supervision() {
  const ctx = await exigir("supervision");
  const filtro = ctx.rol === "JEFE_SERVICIO" ? { servicios: { has: ctx.servicioId ?? "-" } } : {};
  const d = await conPrestador(ctx.prestador.id, async (tx) => ({
    practicas: await tx.practica.findMany({ where: { ...filtro, estado: { in: ["HABILITADO", "EN_PRACTICA", "EVALUADO"] } }, include: { alumno: true, evaluaciones: { orderBy: { fecha: "desc" }, select: { fecha: true, resultado: true } } }, orderBy: { alumno: { nombre: "asc" } } }),
    pautas: await tx.pautaSupervision.findMany({ orderBy: [{ nombre: "asc" }, { version: "desc" }] }),
    servicios: await tx.servicio.findMany({ orderBy: { nombre: "asc" } }),
  }));
  const sv = new Map(d.servicios.map((s) => [s.id, s.nombre]));
  const sin = d.practicas.filter((p) => p.evaluaciones.length === 0).length;
  return (
    <>
      <Cabecera icono="clip" titulo="Supervisión y evaluación" bajada="Aplica la pauta a cada alumno habilitado. Al cerrarla se genera el PDF firmado (elemento medible 4)." />
      <div className="kpis">
        <div className="kpi"><p>Alumnos para evaluar</p><strong>{d.practicas.length}</strong><small>Habilitados o en práctica</small></div>
        <div className="kpi"><p>Sin ninguna evaluación</p><strong className={sin ? "a" : "g"}>{sin}</strong><small>Prioriza a estos alumnos</small></div>
        <div className="kpi"><p>Pautas vigentes</p><strong>{new Set(d.pautas.map((p) => p.nombre)).size}</strong><small>Cargadas por Calidad</small></div>
      </div>
      <div className="tw">
        <table>
          <thead><tr><th>Alumno</th><th>Servicio</th><th>Estado</th><th>Evaluaciones</th><th>Última</th><th></th></tr></thead>
          <tbody>
            {d.practicas.length === 0 && <tr><td colSpan={6} className="empty" style={{ padding: 30 }}>No hay alumnos habilitados todavía.</td></tr>}
            {d.practicas.map((p) => (
              <tr key={p.id}>
                <td><b style={{ fontWeight: 500 }}>{p.alumno.nombre}</b><span className="sm2">{p.alumno.carrera} · {p.alumno.nivel}</span></td>
                <td>{p.servicios.map((s) => sv.get(s)).join(", ")}</td>
                <td><span className={`pill ${ESTADO_PRACTICA[p.estado][1]}`}>{ESTADO_PRACTICA[p.estado][0]}</span></td>
                <td>{p.evaluaciones.length}</td>
                <td>{p.evaluaciones[0] ? `${fecha(p.evaluaciones[0].fecha)} · ${(p.evaluaciones[0].resultado as { logro: number }).logro} %` : "—"}</td>
                <td>{d.pautas.length > 0 && (ctx.rol === "JEFE_SERVICIO" || ctx.rol === "CALIDAD") && <Link className="btn sm pri" href={`/supervision/evaluar/${p.id}`}>Evaluar</Link>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 style={{ marginTop: 24 }}>Pautas de supervisión</h2>
      <div className="tw">
        <table>
          <thead><tr><th>Pauta</th><th>Versión</th><th>Ítems</th><th>Puntos de verificación</th></tr></thead>
          <tbody>
            {d.pautas.length === 0 && <tr><td colSpan={4} className="empty" style={{ padding: 30 }}>Aún no hay pautas.{ctx.rol === "CALIDAD" ? " Crea la primera abajo." : " Calidad debe cargarlas."}</td></tr>}
            {d.pautas.map((p) => <tr key={p.id}><td><b style={{ fontWeight: 500 }}>{p.nombre}</b></td><td>v{p.version}</td><td>{(p.items as string[]).length}</td><td>{p.puntosVerificacionIds.map((i) => sv.get(i)).join(", ") || "Todos"}</td></tr>)}
          </tbody>
        </table>
      </div>
      {ctx.rol === "CALIDAD" && (
        <FormAccion accion={crearPauta} boton="Guardar pauta">
          <h2>Nueva pauta (o nueva versión)</h2>
          <p className="lead" style={{ marginTop: -6, marginBottom: 12 }}>Si usas el mismo nombre de una pauta existente, se guarda como versión nueva. La importación desde el sistema de calidad queda pendiente de definir.</p>
          <label className="l" htmlFor="nombre">Nombre</label><input className="f" id="nombre" name="nombre" required />
          <label className="l" htmlFor="items" style={{ marginTop: 12 }}>Ítems (uno por línea)</label><textarea className="f" id="items" name="items" rows={6} required placeholder={"Realiza el lavado de manos según protocolo\nIdentifica correctamente al paciente\n…"} />
          <p className="l" style={{ marginTop: 12 }}>Puntos de verificación</p>
          <div className="chips">{d.servicios.filter((s) => s.esPuntoVerificacion).map((s) => <label key={s.id} className="chk"><input type="checkbox" name="puntos" value={s.id} />{s.nombre}</label>)}</div>
        </FormAccion>
      )}
    </>
  );
}
