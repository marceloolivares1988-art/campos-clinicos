import { exigir } from "@/lib/auth";
import { conPrestador, prisma } from "@/lib/db";
import { mesActual } from "@/lib/asistencia";
import { fecha } from "@/lib/formato";
import { nombreMes, resumenMes } from "@/lib/pago";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { cerrarMes } from "./acciones";

const mesesAtras = (n: number) => Array.from({ length: n }, (_, i) => { const [a, m] = mesActual().split("-").map(Number); const d = new Date(Date.UTC(a, m - 1 - i, 1)); return d.toISOString().slice(0, 7); });

export default async function Pago({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const ctx = await exigir("pago");
  const sp = await searchParams;
  const mes = /^\d{4}-\d{2}$/.test(sp.mes ?? "") && sp.mes! <= mesActual() ? sp.mes! : mesesAtras(2)[1];
  const d = await conPrestador(ctx.prestador.id, async (tx) => ({
    insts: await tx.institucionEducacional.findMany({ orderBy: { nombre: "asc" } }),
    res: await resumenMes(tx, mes),
    cierres: await tx.cierreAsistencia.findMany({ where: { mes } }),
  }));
  const ids = d.cierres.flatMap((c) => [c.cerradoPorId, c.conformidadPorId]).filter(Boolean) as string[];
  const nombres = new Map((await prisma.usuario.findMany({ where: { id: { in: ids } } })).map((u) => [u.id, u.nombre]));
  const filas = d.insts.map((i) => ({ i, r: d.res.get(i.id), c: d.cierres.find((c) => c.institucionId === i.id) })).filter((x) => x.r || x.c);
  const esCalidad = ctx.rol === "CALIDAD";
  return (
    <>
      <Cabecera icono="pay" titulo="Asistencia para pago" bajada="Cada mes, Calidad cierra la asistencia validada de cada institución. La universidad da su conformidad en su portal y con eso se emite el pago." />
      <form className="tools">
        <label className="l" htmlFor="mes" style={{ margin: 0 }}>Mes</label>
        <select className="f" id="mes" name="mes" defaultValue={mes} style={{ width: "auto" }}>{mesesAtras(12).map((m) => <option key={m} value={m}>{nombreMes(m)}</option>)}</select>
        <button className="btn sm">Ver</button>
      </form>
      <div className="tw">
        <table>
          <thead><tr><th>Institución</th><th>Alumnos</th><th>Días validados</th><th>Horas validadas</th><th>Sin validar</th><th>Conformidad universidad</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {filas.length === 0 && <tr><td colSpan={8} className="empty" style={{ padding: 30 }}>No hay asistencia registrada en {nombreMes(mes).toLowerCase()}.</td></tr>}
            {filas.map(({ i, r, c }) => {
              const estado = c ? (c.conformidadEn ? ["Listo para pago", "p-green"] : ["Esperando conformidad", "p-blue"]) : r?.pendientes ? ["Con pendientes de validar", "p-amber"] : ["Abierto", "p-grey"];
              return (
                <tr key={i.id}>
                  <td><b style={{ fontWeight: 500 }}>{i.nombre}</b></td>
                  <td>{c?.alumnos ?? r?.conAsistencia ?? 0}</td>
                  <td>{c?.diasValidados ?? r?.dias ?? 0}</td>
                  <td>{Number(c?.horasValidadas ?? r?.horas ?? 0).toLocaleString("es-CL")} h</td>
                  <td>{c ? 0 : r?.pendientes ?? 0}</td>
                  <td>{c?.conformidadEn ? <span className="pill p-green">Dada el {fecha(c.conformidadEn)}</span> : c ? <span className="pill p-amber">Pendiente</span> : "—"}</td>
                  <td><span className={`pill ${estado[1]}`}>{estado[0]}</span>{c && <span className="sm2">Cerrado por {nombres.get(c.cerradoPorId)}</span>}</td>
                  <td>
                    {c?.pdf ? <a className="btn sm" href={`/archivos/cierre/${c.id}`} target="_blank">Lista PDF</a>
                      : esCalidad && mes < mesActual() && r && !r.pendientes && r.dias > 0 ? (
                        <FormAccion accion={cerrarMes} boton="Cerrar mes" className=""><input type="hidden" name="institucionId" value={i.id} /><input type="hidden" name="mes" value={mes} /></FormAccion>
                      ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {mes >= mesActual() && <p className="sample">{nombreMes(mes)} está en curso: se puede cerrar cuando termine.</p>}
      <p className="sample">Un mes cerrado no se puede modificar: la base de datos lo impide.</p>
    </>
  );
}
