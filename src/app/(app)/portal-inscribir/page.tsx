import Link from "next/link";
import { conPrestador } from "@/lib/db";
import { ocupacionCupos } from "@/lib/practicas";
import { portal } from "@/lib/portal";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { inscribirAlumno } from "./acciones";

export default async function Inscribir() {
  const { ctx, ins, conv } = await portal("portal-inscribir");
  const cupos = (await conPrestador(ctx.prestador.id, (tx) => ocupacionCupos(tx))).filter((c) => c.instituciones.some((i) => i.institucionId === ins.id));
  return (
    <>
      <Cabecera icono="doc" titulo="Inscribir alumno" bajada={`${ins.nombre} · ${ctx.prestador.nombre}`}>
        <Link className="btn" href="/portal-alumnos">Volver</Link>
      </Cabecera>
      {!conv.vigente ? <div className="bad">El convenio no está vigente ({conv.texto.toLowerCase()}). No se pueden inscribir alumnos hasta que Calidad lo renueve.</div> : (
        <FormAccion accion={inscribirAlumno} boton="Inscribir alumno">
          <h2>1. Datos del alumno</h2>
          <div className="form3">
            <div><label className="l" htmlFor="rut">RUT</label><input className="f" id="rut" name="rut" placeholder="12.345.678-5" required /></div>
            <div><label className="l" htmlFor="nombre">Nombre completo</label><input className="f" id="nombre" name="nombre" required /></div>
            <div><label className="l" htmlFor="email">Correo del alumno <span className="sm2" style={{ display: "inline" }}>(para que marque asistencia)</span></label><input className="f" id="email" name="email" type="email" /></div>
            <div><label className="l" htmlFor="carrera">Carrera</label><select className="f" id="carrera" name="carrera">{ins.carreras.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className="l" htmlFor="nivel">Nivel</label><input className="f" id="nivel" name="nivel" placeholder="Internado, 4.º año…" required /></div>
          </div>
          <h2 style={{ marginTop: 22 }}>2. Período de la práctica</h2>
          <div className="form3">
            <div><label className="l" htmlFor="inicio">Inicio</label><input className="f" id="inicio" name="inicio" type="date" required /></div>
            <div><label className="l" htmlFor="termino">Término</label><input className="f" id="termino" name="termino" type="date" required /></div>
          </div>
          <h2 style={{ marginTop: 22 }}>3. Servicios de rotación</h2>
          <p className="lead" style={{ marginTop: -6, marginBottom: 10 }}>Solo puedes elegir servicios con cupo libre para la carrera del alumno.</p>
          {cupos.length === 0 ? <div className="warn">Calidad aún no te asigna cupos.</div> : (
            <div className="svc">
              {cupos.map((c) => (
                <label key={c.id} className={c.libres ? "" : "off"}>
                  <input type="checkbox" name="cupos" value={c.id} disabled={!c.libres} style={{ marginRight: 6 }} />
                  <b>{c.servicio.nombre}</b>{c.servicio.esPuntoVerificacion && <span className="pill p-blue" style={{ marginLeft: 6 }}>DP 4.2</span>}
                  <span className="sm2">{c.carrera} · {c.nivel} · {c.libres ? `${c.libres} libre${c.libres > 1 ? "s" : ""}` : "Completo"}</span>
                </label>
              ))}
            </div>
          )}
        </FormAccion>
      )}
    </>
  );
}
