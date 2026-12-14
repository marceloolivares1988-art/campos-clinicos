import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { CARRERAS } from "@/lib/formato";
import { NIVELES_SUPERVISION, SIN_DEFINIR } from "@/lib/dp42";
import { cambiarObligatorio, cambiarSupervision, crearActividades, crearRequisito, quitarActividad } from "./acciones";

export default async function Requisitos() {
  const ctx = await exigir("requisitos");
  const { reqs, servicios, acts, grupos } = await conPrestador(ctx.prestador.id, async (tx) => ({
    reqs: await tx.requisito.findMany({ orderBy: [{ obligatorio: "desc" }, { nombre: "asc" }] }),
    servicios: await tx.servicio.findMany({ orderBy: { nombre: "asc" } }),
    acts: await tx.actividadPermitida.findMany({ orderBy: [{ carrera: "asc" }, { nivel: "asc" }, { creadaEn: "asc" }] }),
    // Carreras y niveles con alumnos activos: deben tener su listado (EM 1).
    grupos: await tx.alumno.groupBy({ by: ["carrera", "nivel"], where: { practicas: { some: { estado: { in: ["INSCRITO", "DOCUMENTACION_PENDIENTE", "EN_REVISION", "HABILITADO", "EN_PRACTICA"] } } } }, _count: true }),
  }));
  const porGrupo = new Map<string, typeof acts>();
  for (const a of acts) porGrupo.set(`${a.carrera}|${a.nivel}`, [...(porGrupo.get(`${a.carrera}|${a.nivel}`) ?? []), a]);
  const faltan = grupos.filter((g) => !porGrupo.has(`${g.carrera}|${g.nivel}`));
  const niveles = [...new Set(["Internado", "Práctica profesional", "Práctica técnica", ...grupos.map((g) => g.nivel), ...acts.map((a) => a.nivel)])];
  const nom = (ids: string[]) => ids.length ? ids.map((i) => servicios.find((s) => s.id === i)?.nombre).filter(Boolean).join(", ") : "Todos los servicios";
  return (
    <>
      <Cabecera icono="doc" titulo="Requisitos de ingreso" bajada="Documentos que la institución debe subir antes de que el alumno quede habilitado, y actividades permitidas por carrera y nivel." />
      <div className="tw">
        <table>
          <thead><tr><th>Requisito</th><th>Origen</th><th>Aplica a</th><th>Vigencia</th><th>Obligatorio</th></tr></thead>
          <tbody>
            {reqs.map((r) => (
              <tr key={r.id}>
                <td><b style={{ fontWeight: 500 }}>{r.nombre}</b></td>
                <td>{r.origen === "pauta" ? "Pauta DP 4.2" : "Hospital"}</td>
                <td>{nom(r.serviciosIds)}</td>
                <td>{r.vigenciaDias ? `${r.vigenciaDias} días` : "—"}</td>
                <td><form action={cambiarObligatorio}><input type="hidden" name="id" value={r.id} /><button className={`pill ${r.obligatorio ? "p-green" : "p-grey"}`} style={{ border: 0, cursor: "pointer" }} title="Cambiar">{r.obligatorio ? "Sí" : "No"}</button></form></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <FormAccion accion={crearRequisito} boton="Agregar requisito">
        <h2>Nuevo requisito</h2>
        <div className="form3">
          <div><label className="l" htmlFor="nombre">Nombre</label><input className="f" id="nombre" name="nombre" placeholder="Ej.: Certificado de vacuna hepatitis B" required /></div>
          <div><label className="l" htmlFor="origen">Origen</label><select className="f" id="origen" name="origen"><option value="hospital">Hospital</option><option value="pauta">Pauta DP 4.2</option></select></div>
          <div><label className="l" htmlFor="vigenciaDias">Vigencia en días <span className="sm2" style={{ display: "inline" }}>(opcional)</span></label><input className="f" id="vigenciaDias" name="vigenciaDias" type="number" min="1" /></div>
        </div>
        <label className="chk" style={{ marginTop: 12 }}><input type="checkbox" name="obligatorio" defaultChecked />Obligatorio</label>
        <p className="l" style={{ marginTop: 14 }}>Aplica solo a estos servicios <span className="sm2" style={{ display: "inline" }}>(si no marcas ninguno, aplica a todos)</span></p>
        <div className="chips">{servicios.map((s) => <label key={s.id} className="chk"><input type="checkbox" name="servicios" value={s.id} />{s.nombre}</label>)}</div>
      </FormAccion>

      <h2 id="actividades" style={{ marginTop: 30 }}>Actividades permitidas por carrera y nivel</h2>
      <p className="lead" style={{ margin: "-6px 0 12px" }}>Qué puede hacer cada alumno según su carrera y nivel, y con qué supervisión. Es lo que piden los elementos medibles 1 y 2 de la DP 4.2.</p>
      {faltan.length > 0 && <div className="bad" style={{ marginBottom: 14 }}><b>Falta el listado de actividades</b> para {faltan.map((g) => `${g.carrera} · ${g.nivel} (${g._count} alumno${g._count === 1 ? "" : "s"})`).join(", ")}. Sin él no se cumplen los elementos medibles 1 y 2.</div>}
      {porGrupo.size === 0 && <div className="card empty">Aún no hay actividades. Agrega la primera abajo.</div>}
      {[...porGrupo.entries()].map(([k, lista]) => (
        <div key={k} className="tw" style={{ marginBottom: 14 }}>
          <table>
            <thead><tr><th>{lista[0].carrera} · {lista[0].nivel}</th><th style={{ width: 340 }}>Nivel de supervisión</th><th style={{ width: 90 }}></th></tr></thead>
            <tbody>
              {lista.map((a) => (
                <tr key={a.id}>
                  <td>{a.procedimiento}</td>
                  <td>
                    <form action={cambiarSupervision} style={{ display: "flex", gap: 6 }}>
                      <input type="hidden" name="id" value={a.id} />
                      <select className="f" name="nivelSupervision" defaultValue={a.nivelSupervision} aria-label={`Supervisión de ${a.procedimiento}`} style={{ minHeight: 36, ...(a.nivelSupervision === SIN_DEFINIR ? { borderColor: "var(--red)" } : {}) }}>
                        {[...new Set([...NIVELES_SUPERVISION, a.nivelSupervision])].map((n) => <option key={n}>{n}</option>)}
                      </select>
                      <button className="btn sm">Guardar</button>
                    </form>
                  </td>
                  <td><form action={quitarActividad}><input type="hidden" name="id" value={a.id} /><button className="btn sm" aria-label={`Quitar ${a.procedimiento}`}>Quitar</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      <FormAccion accion={crearActividades} boton="Agregar actividades">
        <h2>Agregar actividades</h2>
        <div className="form3">
          <div><label className="l" htmlFor="carrera">Carrera</label><select className="f" id="carrera" name="carrera" defaultValue={faltan[0]?.carrera}>{CARRERAS.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className="l" htmlFor="nivel">Nivel</label><input className="f" id="nivel" name="nivel" list="niveles" defaultValue={faltan[0]?.nivel} placeholder="Ej.: Internado" required /><datalist id="niveles">{niveles.map((n) => <option key={n} value={n} />)}</datalist></div>
          <div><label className="l" htmlFor="nivelSupervision">Nivel de supervisión</label><select className="f" id="nivelSupervision" name="nivelSupervision">{NIVELES_SUPERVISION.map((n) => <option key={n}>{n}</option>)}</select></div>
        </div>
        <label className="l" htmlFor="procedimientos" style={{ marginTop: 12 }}>Actividades <span className="sm2" style={{ display: "inline" }}>(una por línea; puedes pegarlas desde Excel)</span></label>
        <textarea className="f" id="procedimientos" name="procedimientos" rows={5} placeholder={"Control de signos vitales\nAdministración de medicamentos orales\nCuración simple"} required />
      </FormAccion>
    </>
  );
}
