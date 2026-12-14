import Link from "next/link";
import { exigir } from "@/lib/auth";
import { conPrestador, prisma } from "@/lib/db";
import { Cabecera } from "@/components/Cabecera";
import { Icono } from "@/components/Icono";
import { calcularDp42, periodoActual, UMBRAL, type EstadoPunto } from "@/lib/dp42";
import { correosDe, ejemplosReales, reglasDe } from "@/lib/alertas";
import { REGLAS_BASE } from "@/lib/alertasBase";
import { hayServicioCorreo, remitente } from "@/lib/correo";
import { fechaHora } from "@/lib/formato";
import { EditorAlertas } from "./EditorAlertas";

const COLOR: Record<EstadoPunto, string> = { Cumple: "var(--green)", "En riesgo": "#d97706", "No cumple": "var(--red)", "No aplica": "#94a3b8" };
const ESTADO: Record<string, [string, string]> = {
  enviado: ["Enviado", "p-green"], sin_servicio: ["Sin servicio de correo", "p-amber"], sin_destinatario: ["Sin destinatario", "p-grey"], error: ["Error", "p-red"], pendiente: ["En cola", "p-blue"],
};

export default async function Alertas() {
  const ctx = await exigir("alertas");
  const prestador = await prisma.prestador.findUniqueOrThrow({ where: { id: ctx.prestador.id } });
  const d = await conPrestador(ctx.prestador.id, async (tx) => {
    const reglas = await reglasDe(tx, ctx.prestador.id);
    const rep = await calcularDp42(tx, periodoActual());
    return {
      reglas, rep,
      ejemplos: await ejemplosReales(tx, prestador, reglas, rep),
      envios: await tx.alertaEnvio.findMany({ orderBy: { fechaHora: "desc" }, take: 30 }),
      flujos: await tx.notificacion.findMany({ where: { estado: { not: "pendiente" } }, orderBy: { creadaEn: "desc" }, take: 15 }),
      cola: await tx.notificacion.count({ where: { estado: "pendiente" } }),
    };
  }, 20_000);
  const [calidad, direccion, jefes] = await Promise.all([correosDe(ctx.prestador.id, ["CALIDAD"]), correosDe(ctx.prestador.id, ["DIRECCION"]), correosDe(ctx.prestador.id, ["JEFE_SERVICIO"])]);
  const g = d.rep.global;
  const ap = d.rep.puntos.filter((p) => p.estado !== "No aplica");
  const nc = ap.filter((p) => p.estado === "No cumple"), rg = ap.filter((p) => p.estado === "En riesgo");
  const reglas = REGLAS_BASE.map((b) => {
    const r = d.reglas.find((x) => x.clave === b.clave)!;
    return { ...b, activa: r.activa, destinos: r.destinos, copia: r.copia, asunto: r.asunto, cuerpo: r.cuerpo, boton: r.boton, cuando: r.cuando, editada: !!r.editadaEn, ejemplo: d.ejemplos[b.clave] ?? b.ejemplo, original: { asunto: b.asunto, cuerpo: b.cuerpo, boton: b.boton } };
  });
  return (
    <>
      <Cabecera icono="bell" titulo="Alertas de cumplimiento DP 4.2" bajada={`El sistema revisa los elementos medibles por punto de verificación y avisa por correo cuando la DP 4.2 deja de cumplirse o está en riesgo (umbral ${UMBRAL} %).`}>
        <Link className="btn pri" href="/acreditacion">Ver reporte DP 4.2</Link>
      </Cabecera>
      {!hayServicioCorreo() && <div className="warn" style={{ marginBottom: 14 }}><b>Todavía no hay servicio de correo configurado.</b> Las alertas se calculan y quedan en el historial, pero no salen correos hasta que se configure el envío (SMTP_URL y MAIL_FROM).</div>}
      {g.aplicables > 0 ? (
        <div className={!g.cumple ? "bad" : nc.length ? "warn" : "info"} style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap", marginBottom: 16, fontSize: 14 }}>
          <strong style={{ fontSize: 30, lineHeight: 1 }}>{g.pc} %</strong>
          <div style={{ flex: "1 1 280px" }}>
            <b>{g.cumple ? "Hoy el prestador cumple la DP 4.2" : "Hoy el prestador NO cumple la DP 4.2"}</b> ({g.cumplen} de {g.aplicables} elementos, umbral {UMBRAL} %).<br />
            {nc.map((x) => `${x.nombre} no cumple (${x.pc} %, falta ${x.falta.join(" y ")})`).join(". ")}{nc.length ? ". " : ""}
            {rg.length > 0 && `${rg.map((x) => x.nombre).join(" y ")} en riesgo: un elemento más y quedan bajo el umbral.`}
          </div>
        </div>
      ) : <div className="info" style={{ marginBottom: 16 }}>Aún no hay alumnos rotando en los puntos de verificación, así que no hay nada que alertar.</div>}
      {ap.length > 0 && (
        <div className="kpis">
          {ap.map((x) => (
            <div key={x.id} className="kpi" style={{ borderLeft: `4px solid ${COLOR[x.estado]}` }}>
              <p>{x.nombre}</p><strong style={{ color: COLOR[x.estado] }}>{x.pc} %</strong>
              <small>{x.estado}{x.falta.length ? ` · falta ${x.falta.join(", ")}` : ""}</small>
            </div>
          ))}
        </div>
      )}
      <EditorAlertas
        reglas={reglas}
        casilla={prestador.correoPrueba ?? ctx.usuario.email}
        de={remitente()}
        prestador={ctx.prestador.nombre}
        personas={{ CALIDAD: calidad.length, DIRECCION: direccion.length, JEFE_SERVICIO: jefes.length }}
      />
      <h2 style={{ marginTop: 22 }}>Historial de alertas enviadas</h2>
      {d.envios.length === 0 ? <div className="card empty">Todavía no se ha enviado ninguna alerta.</div> : (
        <div className="tw"><table>
          <thead><tr><th>Fecha y hora</th><th>Alerta</th><th>Para</th><th>Estado</th></tr></thead>
          <tbody>{d.envios.map((e) => (
            <tr key={e.id}>
              <td style={{ whiteSpace: "nowrap" }}>{fechaHora(e.fechaHora)}</td>
              <td>{e.prueba && <span className="pill p-violet" style={{ marginRight: 6 }}>Prueba</span>}{e.asunto}</td>
              <td style={{ overflowWrap: "anywhere" }}>{e.para}</td>
              <td title={e.detalle ?? ""}><span className={`pill ${ESTADO[e.estado]?.[1] ?? "p-grey"}`}>{ESTADO[e.estado]?.[0] ?? e.estado}</span></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <h2 style={{ marginTop: 22 }}><Icono n="mail" s={18} /> Correos de los flujos</h2>
      <p className="lead" style={{ margin: "-6px 0 12px" }}>Invitaciones, documentos completos o rechazados, cierres de mes y el recordatorio de asistencia a las 20:00. {d.cola > 0 && `${d.cola} en cola para el próximo envío.`}</p>
      {d.flujos.length === 0 ? <div className="card empty">Todavía no se ha enviado ningún correo de los flujos.</div> : (
        <div className="tw"><table>
          <thead><tr><th>Fecha y hora</th><th>Aviso</th><th>Estado</th></tr></thead>
          <tbody>{d.flujos.map((n) => (
            <tr key={n.id}><td style={{ whiteSpace: "nowrap" }}>{fechaHora(n.enviadaEn ?? n.creadaEn)}</td><td>{n.evento}</td><td title={n.detalle ?? ""}><span className={`pill ${ESTADO[n.estado]?.[1] ?? "p-grey"}`}>{ESTADO[n.estado]?.[0] ?? n.estado}</span></td></tr>
          ))}</tbody>
        </table></div>
      )}
      <p className="sample">El estado se calcula con los mismos datos del reporte de cumplimiento. Una alerta no se repite el mismo día (ni la misma semana o mes, si es un resumen).</p>
    </>
  );
}
