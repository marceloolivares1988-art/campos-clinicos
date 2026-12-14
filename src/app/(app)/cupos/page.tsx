import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { CARRERAS } from "@/lib/formato";
import { ocupacionCupos } from "@/lib/practicas";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { crearCupo, crearServicio, eliminarCupo } from "./acciones";

const periodoActual = () => { const d = new Date(); return `${d.getFullYear() + (d.getMonth() >= 10 ? 1 : 0)}-${d.getMonth() >= 10 || d.getMonth() < 2 ? 1 : d.getMonth() < 7 ? 1 : 2}`; };

export default async function Cupos() {
  const ctx = await exigir("cupos");
  const { cupos, servicios, insts } = await conPrestador(ctx.prestador.id, async (tx) => ({
    cupos: await ocupacionCupos(tx),
    servicios: await tx.servicio.findMany({ orderBy: [{ esPuntoVerificacion: "desc" }, { nombre: "asc" }] }),
    insts: await tx.institucionEducacional.findMany({ orderBy: { nombre: "asc" } }),
  }));
  return (
    <>
      <Cabecera icono="grid" titulo="Cupos y servicios" bajada="Calidad asigna los cupos por servicio y carrera antes de que las instituciones inscriban alumnos." />
      <div className="tw">
        <table>
          <thead><tr><th>Servicio</th><th>DP 4.2</th><th>Carrera · nivel</th><th>Período</th><th>Instituciones con acceso</th><th>Ocupación</th><th>Disponibilidad</th><th></th></tr></thead>
          <tbody>
            {cupos.length === 0 && <tr><td colSpan={8} className="empty" style={{ padding: 30 }}>Aún no hay cupos. Crea el primero abajo.</td></tr>}
            {cupos.map((c) => (
              <tr key={c.id}>
                <td><b style={{ fontWeight: 500 }}>{c.servicio.nombre}</b></td>
                <td>{c.servicio.esPuntoVerificacion ? <span className="pill p-blue">Punto de verificación</span> : <span className="pill p-grey">Solo registro</span>}</td>
                <td>{c.carrera}<span className="sm2">{c.nivel}</span></td>
                <td>{c.periodo}</td>
                <td>{c.instituciones.map((i) => i.institucion.nombre).join(", ")}</td>
                <td style={{ whiteSpace: "nowrap" }}><span className="bar"><i style={{ width: `${Math.min(100, (c.usados / c.capacidad) * 100)}%`, background: c.libres ? "var(--blue)" : "#d97706" }} /></span> {c.usados}/{c.capacidad}<span className="sm2">{c.cantidad} cupos × {c.alumnosPorCupo} alumno{c.alumnosPorCupo > 1 ? "s" : ""}</span></td>
                <td>{c.libres ? <span className="pill p-green">{c.libres} libre{c.libres > 1 ? "s" : ""}</span> : <span className="pill p-amber">Completo</span>}</td>
                <td>{c.usados === 0 && <form action={eliminarCupo}><input type="hidden" name="id" value={c.id} /><button className="btn sm" aria-label="Eliminar cupo">×</button></form>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="split">
        <FormAccion accion={crearCupo} boton="Crear cupo">
          <h2>Nuevo cupo</h2>
          <div className="form3">
            <div><label className="l" htmlFor="servicioId">Servicio</label><select className="f" id="servicioId" name="servicioId" required>{servicios.map((s) => <option key={s.id} value={s.id}>{s.nombre}{s.esPuntoVerificacion ? " · DP 4.2" : ""}</option>)}</select></div>
            <div><label className="l" htmlFor="carrera">Carrera</label><select className="f" id="carrera" name="carrera">{CARRERAS.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className="l" htmlFor="nivel">Nivel</label><input className="f" id="nivel" name="nivel" placeholder="Internado, 4.º año…" required /></div>
            <div><label className="l" htmlFor="periodo">Período</label><input className="f" id="periodo" name="periodo" defaultValue={periodoActual()} required /></div>
            <div><label className="l" htmlFor="cantidad">Cupos</label><input className="f" id="cantidad" name="cantidad" type="number" min="1" defaultValue="2" required /></div>
            <div><label className="l" htmlFor="alumnosPorCupo">Alumnos por cupo</label><input className="f" id="alumnosPorCupo" name="alumnosPorCupo" type="number" min="1" defaultValue="1" required /></div>
          </div>
          <p className="l" style={{ marginTop: 14 }}>Instituciones con acceso</p>
          <div className="chips">{insts.map((i) => <label key={i.id} className="chk"><input type="checkbox" name="instituciones" value={i.id} />{i.nombre}</label>)}</div>
        </FormAccion>
        <div>
          <FormAccion accion={crearServicio} boton="Agregar servicio">
            <h2>Servicios</h2>
            <div className="chips" style={{ marginBottom: 12 }}>{servicios.map((s) => <span key={s.id} className={`pill ${s.esPuntoVerificacion ? "p-blue" : "p-grey"}`}>{s.nombre}</span>)}</div>
            <label className="l" htmlFor="nombre">Nuevo servicio</label><input className="f" id="nombre" name="nombre" required />
            <label className="chk" style={{ marginTop: 10 }}><input type="checkbox" name="punto" />Es punto de verificación DP 4.2</label>
          </FormAccion>
        </div>
      </div>
    </>
  );
}
