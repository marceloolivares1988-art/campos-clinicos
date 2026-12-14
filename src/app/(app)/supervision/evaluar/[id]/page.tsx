import Link from "next/link";
import { notFound } from "next/navigation";
import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { puedeVerPractica } from "@/lib/practicas";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { cerrarEvaluacion } from "../../acciones";

export default async function Evaluar({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pauta?: string }> }) {
  const { id } = await params;
  const { pauta: pid } = await searchParams;
  const ctx = await exigir("supervision");
  const d = await conPrestador(ctx.prestador.id, async (tx) => {
    const p = await tx.practica.findUnique({ where: { id }, include: { alumno: { include: { institucion: true } } } });
    if (!p || !puedeVerPractica(ctx, p)) return null;
    // Pautas que aplican: las asociadas a alguno de sus servicios, o a todos.
    const todas = await tx.pautaSupervision.findMany({ orderBy: [{ nombre: "asc" }, { version: "desc" }] });
    const ultimas = todas.filter((x, i) => todas.findIndex((y) => y.nombre === x.nombre) === i);
    const pautas = ultimas.filter((x) => x.puntosVerificacionIds.length === 0 || x.puntosVerificacionIds.some((s) => p.servicios.includes(s)));
    return { p, pautas };
  }).catch(() => null);
  if (!d) notFound();
  const pauta = d.pautas.find((x) => x.id === pid) ?? d.pautas[0];
  return (
    <>
      <Cabecera icono="clip" titulo={`Evaluar a ${d.p.alumno.nombre}`} bajada={`${d.p.alumno.carrera} · ${d.p.alumno.nivel} · ${d.p.alumno.institucion.nombre}`}>
        <Link className="btn" href="/supervision">Volver</Link>
      </Cabecera>
      {!pauta ? <div className="warn">No hay pautas para el servicio de este alumno. Calidad debe cargarla.</div> : (
        <>
          {d.pautas.length > 1 && <div className="chips" style={{ marginBottom: 12 }}>{d.pautas.map((x) => <Link key={x.id} className={`chk${x.id === pauta.id ? " on" : ""}`} href={`?pauta=${x.id}`}>{x.nombre}</Link>)}</div>}
          <FormAccion accion={cerrarEvaluacion} boton="Cerrar evaluación y firmar" reiniciar={false}>
            <h2>{pauta.nombre} <span className="sm2" style={{ display: "inline" }}>v{pauta.version}</span></h2>
            <input type="hidden" name="practicaId" value={d.p.id} /><input type="hidden" name="pautaId" value={pauta.id} />
            {(pauta.items as string[]).map((t, i) => (
              <div key={i} className="item">
                <span style={{ flex: "1 1 300px" }}>{i + 1}. {t}</span>
                <div className="opts">
                  <label className="opt"><input type="radio" name={`i${i}`} value="cumple" required />Cumple</label>
                  <label className="opt"><input type="radio" name={`i${i}`} value="no_cumple" />No cumple</label>
                  <label className="opt"><input type="radio" name={`i${i}`} value="no_aplica" />No aplica</label>
                </div>
              </div>
            ))}
            <label className="l" htmlFor="observacion" style={{ marginTop: 12 }}>Observaciones</label>
            <textarea className="f" id="observacion" name="observacion" rows={3} />
            <p className="sample" style={{ marginTop: 10 }}>Al cerrar, el PDF queda firmado con tu nombre, rol, fecha y hora. No se puede editar después.</p>
          </FormAccion>
        </>
      )}
    </>
  );
}
