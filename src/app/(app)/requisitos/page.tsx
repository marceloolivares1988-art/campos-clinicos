import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { cambiarObligatorio, crearRequisito } from "./acciones";

export default async function Requisitos() {
  const ctx = await exigir("requisitos");
  const { reqs, servicios } = await conPrestador(ctx.prestador.id, async (tx) => ({
    reqs: await tx.requisito.findMany({ orderBy: [{ obligatorio: "desc" }, { nombre: "asc" }] }),
    servicios: await tx.servicio.findMany({ orderBy: { nombre: "asc" } }),
  }));
  const nom = (ids: string[]) => ids.length ? ids.map((i) => servicios.find((s) => s.id === i)?.nombre).filter(Boolean).join(", ") : "Todos los servicios";
  return (
    <>
      <Cabecera icono="doc" titulo="Requisitos de ingreso" bajada="Documentos que la institución debe subir antes de que el alumno quede habilitado. Las pautas de supervisión llegan en la fase 3." />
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
    </>
  );
}
