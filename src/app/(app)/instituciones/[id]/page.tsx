import Link from "next/link";
import { notFound } from "next/navigation";
import { exigir } from "@/lib/auth";
import { conPrestador, prisma } from "@/lib/db";
import { estadoConvenio, fecha } from "@/lib/formato";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { agregarConvenio, agregarCoordinador } from "../acciones";

export default async function Institucion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await exigir("instituciones");
  const ins = await conPrestador(ctx.prestador.id, (tx) =>
    tx.institucionEducacional.findUnique({ where: { id }, include: { convenios: { orderBy: { termino: "desc" } }, _count: { select: { alumnos: true } } } }),
  ).catch(() => null);
  if (!ins) notFound();
  const coords = await prisma.membresia.findMany({ where: { prestadorId: ctx.prestador.id, rol: "INSTITUCION", institucionId: id }, include: { usuario: { select: { nombre: true, email: true } } } });
  const e = estadoConvenio(ins.convenios[0]);
  const esCalidad = ctx.rol === "CALIDAD";
  return (
    <>
      <Cabecera icono="bld" titulo={ins.nombre} bajada={`${ins.tipo}${ins.rut ? " · RUT " + ins.rut : ""} · ${ins._count.alumnos} alumnos · ${ins.carreras.join(", ")}`}>
        <span className={`pill ${e.clase}`} style={{ alignSelf: "center" }}>{e.texto}</span>
        <Link className="btn" href="/instituciones">Volver</Link>
      </Cabecera>
      <div className="split">
        <div>
          <h2>Convenios</h2>
          <div className="tw">
            <table>
              <thead><tr><th>Vigencia</th><th>Cobro</th><th>Estado</th><th>PDF</th></tr></thead>
              <tbody>
                {ins.convenios.map((c) => { const s = estadoConvenio(c); return (
                  <tr key={c.id}>
                    <td>{fecha(c.inicio)} al {fecha(c.termino)}</td>
                    <td>{c.unidadCobro ? `Por ${c.unidadCobro}${c.valor ? ` · $${Number(c.valor).toLocaleString("es-CL")}` : ""}` : "Por definir"}</td>
                    <td><span className={`pill ${s.clase}`}>{s.texto}</span></td>
                    <td>{c.pdfFirmado ? <a href={`/archivos/convenio/${c.id}`}>Ver PDF</a> : "—"}</td>
                  </tr>); })}
              </tbody>
            </table>
          </div>
          {esCalidad && (
            <FormAccion accion={agregarConvenio} boton="Agregar convenio">
              <h2>Renovar o agregar convenio</h2>
              <input type="hidden" name="institucionId" value={ins.id} />
              <div className="form3">
                <div><label className="l" htmlFor="inicio">Inicio</label><input className="f" id="inicio" name="inicio" type="date" required /></div>
                <div><label className="l" htmlFor="termino">Término</label><input className="f" id="termino" name="termino" type="date" required /></div>
                <div><label className="l" htmlFor="pdf">PDF firmado</label><input className="f" id="pdf" name="pdf" type="file" accept="application/pdf" /></div>
              </div>
            </FormAccion>
          )}
        </div>
        <div>
          <h2>Acceso al portal</h2>
          <div className="card">
            {coords.length === 0 && <p className="sm2">Nadie tiene acceso todavía.</p>}
            {coords.map((c) => <div key={c.id} className="item"><span><b style={{ fontWeight: 500 }}>{c.usuario.nombre}</b><span className="sm2">{c.usuario.email}</span></span><span className={`pill ${c.activo && e.vigente ? "p-green" : "p-grey"}`}>{c.activo && e.vigente ? "Activo" : "Bloqueado"}</span></div>)}
          </div>
          {esCalidad && (
            <FormAccion accion={agregarCoordinador} boton="Dar acceso">
              <input type="hidden" name="institucionId" value={ins.id} />
              <div className="stack">
                <div><label className="l" htmlFor="nombre">Nombre</label><input className="f" id="nombre" name="nombre" required /></div>
                <div><label className="l" htmlFor="email">Correo</label><input className="f" id="email" name="email" type="email" required /></div>
              </div>
            </FormAccion>
          )}
        </div>
      </div>
    </>
  );
}
