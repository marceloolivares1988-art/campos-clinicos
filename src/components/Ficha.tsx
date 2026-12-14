import { notFound } from "next/navigation";
import type { Contexto } from "@/lib/auth";
import { conPrestador, prisma } from "@/lib/db";
import { ESTADO_DOC, ESTADO_PRACTICA, fecha, fechaHora } from "@/lib/formato";
import { puedeRevisar, puedeVerPractica, requisitosDe } from "@/lib/practicas";
import { jornadas, totales } from "@/lib/asistencia";
import { revisarDocumento, subirDocumento } from "@/app/(app)/alumnos/acciones";
import { FormAccion } from "./FormAccion";

const ACCION: Record<string, [string, string]> = {
  "alumno:inscribir": ["Inscrito por la institución", "#98a2b3"],
  "documento:subir": ["Subió", "#1d6ff2"],
  "documento:corregir": ["Corrigió", "#1d6ff2"],
  "documento:aprobar": ["Aprobó", "#1a8a3f"],
  "documento:rechazar": ["Rechazó", "#e5484d"],
  "practica:cambio_estado": ["Cambio de estado", "#6941c6"],
  "evaluacion:cerrar": ["Evaluación cerrada", "#1a8a3f"],
};

/** Ficha del alumno: datos, documentos (subir o revisar según el rol) y línea de tiempo. */
export async function Ficha({ ctx, alumnoId }: { ctx: Contexto; alumnoId: string }) {
  const data = await conPrestador(ctx.prestador.id, async (tx) => {
    const a = await tx.alumno.findUnique({ where: { id: alumnoId }, include: { institucion: true, practicas: { orderBy: { inicio: "desc" } } } });
    if (!a) return null;
    const p = a.practicas.find((x) => puedeVerPractica(ctx, { servicios: x.servicios, alumno: a }));
    if (!p) return null;
    const [reqs, docs, servicios, marcas, evals] = await Promise.all([
      requisitosDe(tx, p.servicios),
      tx.documentoAlumno.findMany({ where: { practicaId: p.id }, orderBy: { version: "desc" } }),
      tx.servicio.findMany({ where: { id: { in: p.servicios } } }),
      tx.asistencia.findMany({ where: { practicaId: p.id } }),
      tx.evaluacion.findMany({ where: { practicaId: p.id }, include: { pauta: true }, orderBy: { fecha: "desc" } }),
    ]);
    const eventos = await tx.eventoAuditoria.findMany({ where: { entidadId: { in: [a.id, p.id, ...docs.map((d) => d.id), ...evals.map((e) => e.id)] } }, orderBy: { fechaHora: "desc" }, take: 50 });
    return { a, p, reqs, docs, servicios, eventos, asis: totales(jornadas(marcas)), evals };
  });
  if (!data) notFound();
  const { a, p, reqs, docs, servicios, eventos, asis, evals } = data;
  const ids = [...new Set([...eventos.map((e) => e.usuarioId), ...docs.map((d) => d.revisorId)].filter(Boolean) as string[])];
  const nombres = new Map((await prisma.usuario.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true } })).map((u) => [u.id, u.nombre]));
  const sube = (ctx.rol === "INSTITUCION" || ctx.rol === "CALIDAD") && ["INSCRITO", "DOCUMENTACION_PENDIENTE", "EN_REVISION", "HABILITADO"].includes(p.estado);
  const revisa = puedeRevisar(ctx, p.servicios);
  const [estTxt, estCls] = ESTADO_PRACTICA[p.estado];
  const ini = a.nombre.split(" ").slice(0, 2).map((x) => x[0]).join("");
  const obligatorios = reqs.filter((r) => r.obligatorio);
  const aprobados = obligatorios.filter((r) => docs.find((d) => d.requisitoId === r.id && d.vigente)?.estado === "APROBADO").length;

  return (
    <>
      <div className="card" style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <div className="av">{ini}</div>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: 24 }}>{a.nombre}</h1>
          <p className="lead">RUT {a.rut} · {a.carrera} · {a.nivel} · {a.institucion.nombre}</p>
        </div>
        <span className={`pill ${estCls}`} style={{ fontSize: 14 }}>{estTxt}</span>
      </div>
      <div className="meta card" style={{ marginTop: 0 }}>
        <p>Servicios de rotación<b>{servicios.map((s) => s.nombre).join(", ")}</b></p>
        <p>Período<b>{fecha(p.inicio)} al {fecha(p.termino)}</b></p>
        <p>Documentos obligatorios<b>{aprobados} de {obligatorios.length} aprobados</b></p>
        <p>Asistencia validada<b>{asis.dias} días · {asis.horas.toLocaleString("es-CL")} h{asis.pendientes ? ` · ${asis.pendientes} por validar` : ""}</b></p>
        <p>Evaluaciones<b>{evals.length ? evals.map((e) => <a key={e.id} href={`/archivos/evaluacion/${e.id}`} target="_blank" style={{ marginRight: 8 }}>{fecha(e.fecha)} · {(e.resultado as { logro: number }).logro} %</a>) : "Sin evaluaciones"}</b></p>
      </div>
      <div className="split">
        <div className="card">
          <h2>Documentos de ingreso</h2>
          {p.estado === "HABILITADO" && <div className="ok" style={{ marginBottom: 10 }}>Todos los documentos están aprobados. La práctica quedó habilitada y el alumno ya puede marcar asistencia.</div>}
          {reqs.map((r) => {
            const vig = docs.find((d) => d.requisitoId === r.id && d.vigente);
            const hist = docs.filter((d) => d.requisitoId === r.id && !d.vigente);
            const [t, c] = vig ? ESTADO_DOC[vig.estado] : ["Falta subir", "p-grey"];
            return (
              <div key={r.id} className="doc" style={{ flexWrap: "wrap" }}>
                <div style={{ minWidth: 200 }}>
                  <b style={{ fontWeight: 500 }}>{r.nombre}</b>{!r.obligatorio && <span className="sm2" style={{ display: "inline" }}> · opcional</span>}
                  {vig && <span className="sm2">Versión {vig.version} · {fechaHora(vig.cargadoEn)} · <a href={`/archivos/documento/${vig.id}`} target="_blank">Ver archivo</a></span>}
                  {vig?.observacion && <span className="sm2" style={{ color: vig.estado === "RECHAZADO" ? "#b42318" : undefined }}>“{vig.observacion}” — {nombres.get(vig.revisorId ?? "") ?? ""}</span>}
                  {hist.length > 0 && <span className="sm2">{hist.length} versión{hist.length > 1 ? "es" : ""} anterior{hist.length > 1 ? "es" : ""}: {hist.map((h) => <a key={h.id} href={`/archivos/documento/${h.id}`} target="_blank" style={{ marginRight: 6 }}>v{h.version}</a>)}</span>}
                </div>
                <span className={`pill ${c}`}>{t}</span>
                {sube && (!vig || vig.estado === "RECHAZADO") && (
                  <FormAccion accion={subirDocumento} boton={vig ? "Subir corrección" : "Subir"} className="">
                    <input type="hidden" name="practicaId" value={p.id} /><input type="hidden" name="requisitoId" value={r.id} />
                    <input type="file" name="archivo" accept="application/pdf,image/jpeg,image/png" required aria-label={`Archivo de ${r.nombre}`} style={{ fontSize: 13 }} />
                  </FormAccion>
                )}
                {revisa && vig?.estado === "PENDIENTE" && (
                  <FormAccion accion={revisarDocumento} boton="Guardar revisión" className="">
                    <input type="hidden" name="documentoId" value={vig.id} />
                    <div className="opts">
                      <label className="opt"><input type="radio" name="decision" value="aprobar" defaultChecked />Aprobar</label>
                      <label className="opt"><input type="radio" name="decision" value="rechazar" />Rechazar</label>
                    </div>
                    <input className="f" name="observacion" placeholder="Observación (obligatoria si rechazas)" style={{ marginTop: 8 }} aria-label="Observación" />
                  </FormAccion>
                )}
              </div>
            );
          })}
        </div>
        <div className="card">
          <h2>Línea de tiempo</h2>
          <ul className="tl">
            {eventos.map((e) => {
              const [t, color] = ACCION[`${e.entidad}:${e.accion}`] ?? [e.accion, "#98a2b3"];
              const det = e.despues as Record<string, string> | null;
              const extra = e.entidad === "evaluacion" ? `: ${det?.pauta ?? ""} (${det?.logro ?? ""} %)` : e.entidad === "documento" ? ` ${det?.requisito ?? ""}${e.accion === "rechazar" && det?.observacion ? `: “${det.observacion}”` : ""}` : e.entidad === "practica" ? `: ${ESTADO_PRACTICA[(det?.estado ?? "INSCRITO") as keyof typeof ESTADO_PRACTICA][0]}` : "";
              return <li key={e.id} style={{ ["--c" as string]: color }}><b style={{ fontWeight: 500 }}>{t}{extra}</b><br /><small>{fechaHora(e.fechaHora)}{e.usuarioId ? ` · ${nombres.get(e.usuarioId) ?? ""}` : ""}</small></li>;
            })}
            {eventos.length === 0 && <li><small>Sin movimientos todavía.</small></li>}
          </ul>
        </div>
      </div>
    </>
  );
}
