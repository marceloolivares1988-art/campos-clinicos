import { conPrestador } from "@/lib/db";
import { mesActual } from "@/lib/asistencia";
import { fecha } from "@/lib/formato";
import { nombreMes, resumenMes } from "@/lib/pago";
import { portal } from "@/lib/portal";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { darConformidad } from "../pago/acciones";

/** Flujo B, paso 5: la universidad ve la asistencia de sus alumnos, sin poder modificarla, y da conformidad a los cierres. */
export default async function PortalAsistencia() {
  const { ctx, ins } = await portal("portal-asistencia");
  const mes = mesActual();
  const d = await conPrestador(ctx.prestador.id, async (tx) => ({
    res: (await resumenMes(tx, mes, ins.id)).get(ins.id),
    cierres: await tx.cierreAsistencia.findMany({ where: { institucionId: ins.id }, orderBy: { mes: "desc" } }),
  }));
  return (
    <>
      <Cabecera icono="cal" titulo="Asistencia de mis alumnos" bajada={`${ins.nombre} · ${ctx.prestador.nombre}. Solo lectura: la valida el jefe de servicio.`} />
      {d.cierres.length > 0 && (
        <>
          <h2>Cierres mensuales</h2>
          <div className="tw">
            <table>
              <thead><tr><th>Mes</th><th>Alumnos</th><th>Días</th><th>Horas</th><th>Lista firmada</th><th>Tu conformidad</th></tr></thead>
              <tbody>
                {d.cierres.map((c) => (
                  <tr key={c.id}>
                    <td><b style={{ fontWeight: 500 }}>{nombreMes(c.mes)}</b><span className="sm2">Cerrado el {fecha(c.cerradoEn)}</span></td>
                    <td>{c.alumnos}</td><td>{c.diasValidados}</td><td>{Number(c.horasValidadas).toLocaleString("es-CL")} h</td>
                    <td>{c.pdf && <a href={`/archivos/cierre/${c.id}`} target="_blank">Ver PDF</a>}</td>
                    <td>{c.conformidadEn ? <span className="pill p-green">Dada el {fecha(c.conformidadEn)}</span> : <FormAccion accion={darConformidad} boton="Dar conformidad" className=""><input type="hidden" name="id" value={c.id} /></FormAccion>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <h2>{nombreMes(mes)} (en curso)</h2>
      <div className="tw">
        <table>
          <thead><tr><th>Alumno</th><th>Carrera</th><th>Días validados</th><th>Horas validadas</th><th>Por validar</th></tr></thead>
          <tbody>
            {!d.res && <tr><td colSpan={5} className="empty" style={{ padding: 30 }}>Aún no hay marcas este mes.</td></tr>}
            {d.res?.alumnos.map((a) => (
              <tr key={a.rut}><td><b style={{ fontWeight: 500 }}>{a.nombre}</b><span className="sm2">{a.rut}</span></td><td>{a.carrera}</td><td>{a.dias}</td><td>{a.horas.toLocaleString("es-CL")} h</td><td>{a.pendientes}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
