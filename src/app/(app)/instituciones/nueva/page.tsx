import Link from "next/link";
import { exigir } from "@/lib/auth";
import { CARRERAS } from "@/lib/formato";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { crearInstitucion } from "../acciones";

export default async function Nueva() {
  await exigir("instituciones");
  return (
    <>
      <Cabecera icono="bld" titulo="Nueva institución" bajada="Al guardar, el coordinador recibe su acceso al portal. Queda activo mientras el convenio esté vigente.">
        <Link className="btn" href="/instituciones">Volver</Link>
      </Cabecera>
      <FormAccion accion={crearInstitucion} boton="Crear institución">
        <h2>1. La institución</h2>
        <div className="form3">
          <div><label className="l" htmlFor="nombre">Nombre</label><input className="f" id="nombre" name="nombre" required /></div>
          <div><label className="l" htmlFor="rut">RUT <span className="sm2" style={{ display: "inline" }}>(opcional)</span></label><input className="f" id="rut" name="rut" placeholder="70.123.456-7" /></div>
          <div><label className="l" htmlFor="tipo">Tipo</label><select className="f" id="tipo" name="tipo"><option>Universidad</option><option>Instituto profesional</option><option>Centro de formación técnica</option></select></div>
        </div>
        <p className="l" style={{ marginTop: 14 }}>Carreras que envía</p>
        <div className="chips">{CARRERAS.map((c) => <label key={c} className="chk"><input type="checkbox" name="carreras" value={c} />{c}</label>)}</div>
        <h2 style={{ marginTop: 22 }}>2. El convenio</h2>
        <div className="form3">
          <div><label className="l" htmlFor="inicio">Inicio</label><input className="f" id="inicio" name="inicio" type="date" required /></div>
          <div><label className="l" htmlFor="termino">Término</label><input className="f" id="termino" name="termino" type="date" required /></div>
          <div><label className="l" htmlFor="pdf">Convenio firmado (PDF)</label><input className="f" id="pdf" name="pdf" type="file" accept="application/pdf" /></div>
          <div><label className="l" htmlFor="unidadCobro">Se cobra por</label><select className="f" id="unidadCobro" name="unidadCobro"><option value="">Por definir</option><option value="día">Día</option><option value="hora">Hora</option><option value="alumno-mes">Alumno-mes</option></select></div>
          <div><label className="l" htmlFor="valor">Valor ($)</label><input className="f" id="valor" name="valor" type="number" min="0" step="1" /></div>
        </div>
        <h2 style={{ marginTop: 22 }}>3. Coordinador de la institución</h2>
        <div className="form3">
          <div><label className="l" htmlFor="coordNombre">Nombre</label><input className="f" id="coordNombre" name="coordNombre" required /></div>
          <div><label className="l" htmlFor="coordEmail">Correo</label><input className="f" id="coordEmail" name="coordEmail" type="email" required /></div>
        </div>
      </FormAccion>
    </>
  );
}
