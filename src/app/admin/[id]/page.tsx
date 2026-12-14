import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirAdminRanvi } from "@/lib/auth";
import { conPrestador, prisma } from "@/lib/db";
import { Cabecera } from "@/components/Cabecera";
import { FormAccion } from "@/components/FormAccion";
import { calcularDp42, periodoActual, UMBRAL } from "@/lib/dp42";
import { fechaHora } from "@/lib/formato";
import { NOMBRE_ROL } from "@/lib/permisos";
import { agregarAcceso, cambiarAcceso, editarPrestador, reiniciarClave } from "./acciones";

const UUID = /^[0-9a-f-]{36}$/i;

export default async function PrestadorAdmin({ params }: { params: Promise<{ id: string }> }) {
  await exigirAdminRanvi();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const p = await prisma.prestador.findUnique({ where: { id } });
  if (!p) notFound();
  const ms = await prisma.membresia.findMany({ where: { prestadorId: id }, include: { usuario: true }, orderBy: [{ activo: "desc" }, { rol: "asc" }, { usuario: { nombre: "asc" } }] });
  const d = await conPrestador(id, async (tx) => ({
    dp: (await calcularDp42(tx, periodoActual())).global,
    alumnos: await tx.alumno.count(),
    instituciones: await tx.institucionEducacional.count(),
    eventos: await tx.eventoAuditoria.findMany({ orderBy: { fechaHora: "desc" }, take: 12 }),
  }), 20_000);
  const nombres = new Map((await prisma.usuario.findMany({ where: { id: { in: d.eventos.map((e) => e.usuarioId).filter((x): x is string => !!x) } }, select: { id: true, nombre: true } })).map((u) => [u.id, u.nombre]));
  return (
    <>
      <p><Link href="/admin">← Prestadores</Link></p>
      <Cabecera icono="bld" titulo={p.nombre} bajada={`${p.slug}.camposclinicos.cl · creado el ${fechaHora(p.creadoEn)}`} />
      <div className="kpis">
        <div className="kpi"><p>Alumnos</p><strong className="b">{d.alumnos}</strong><small>{d.instituciones} instituciones</small></div>
        <div className="kpi"><p>Accesos activos</p><strong>{ms.filter((m) => m.activo).length}</strong><small>{ms.length} en total</small></div>
        <div className="kpi"><p>Cumplimiento DP 4.2</p><strong className={d.dp.aplicables ? (d.dp.cumple ? "g" : "r") : ""}>{d.dp.aplicables ? `${d.dp.pc} %` : "—"}</strong><small>{d.dp.aplicables ? `Umbral ${UMBRAL} %` : "Sin alumnos rotando"}</small></div>
      </div>
      <FormAccion accion={editarPrestador} boton="Guardar cambios" reiniciar={false}>
        <h2>Datos del prestador</h2>
        <input type="hidden" name="id" value={p.id} />
        <div className="form3">
          <div><label className="l" htmlFor="nombre">Nombre</label><input className="f" id="nombre" name="nombre" defaultValue={p.nombre} required /></div>
          <div><label className="l" htmlFor="tipo">Tipo</label><select className="f" id="tipo" name="tipo" defaultValue={p.tipo}><option>Clínica</option><option>Hospital</option><option>Centro médico</option></select></div>
          <div><label className="l" htmlFor="estado">Estado</label><select className="f" id="estado" name="estado" defaultValue={p.estado}><option value="ACTIVO">Activo</option><option value="EN_IMPLEMENTACION">En implementación</option><option value="SUSPENDIDO">Suspendido (nadie puede entrar)</option></select></div>
        </div>
      </FormAccion>
      <h2>Personas con acceso</h2>
      <div className="tw"><table>
        <thead><tr><th>Persona</th><th>Rol</th><th>Último ingreso</th><th>Acceso</th><th></th></tr></thead>
        <tbody>{ms.map((m) => (
          <tr key={m.id} style={m.activo ? undefined : { opacity: 0.55 }}>
            <td><b style={{ fontWeight: 500 }}>{m.usuario.nombre}</b><span className="sm2">{m.usuario.email}{m.usuario.debeCambiarClave ? " · con clave temporal" : ""}{m.usuario.bloqueadoHasta && m.usuario.bloqueadoHasta > new Date() ? " · bloqueado por intentos" : ""}</span></td>
            <td>{NOMBRE_ROL[m.rol]}</td>
            <td>{m.usuario.ultimoIngreso ? fechaHora(m.usuario.ultimoIngreso) : "Nunca"}</td>
            <td><form action={cambiarAcceso}><input type="hidden" name="membresiaId" value={m.id} /><button className={`pill ${m.activo ? "p-green" : "p-grey"}`} style={{ border: 0, cursor: "pointer" }} title="Cambiar">{m.activo ? "Activo" : "Desactivado"}</button></form></td>
            <td>{!m.usuario.esAdminRanvi && <FormAccion accion={reiniciarClave} boton="Clave temporal" className="" reiniciar={false}><input type="hidden" name="membresiaId" value={m.id} /></FormAccion>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <FormAccion accion={agregarAcceso} boton="Dar acceso">
        <h2>Dar acceso a Calidad o Dirección</h2>
        <input type="hidden" name="prestadorId" value={p.id} />
        <div className="form3">
          <div><label className="l" htmlFor="an">Nombre</label><input className="f" id="an" name="nombre" required /></div>
          <div><label className="l" htmlFor="ae">Correo</label><input className="f" id="ae" name="email" type="email" required /></div>
          <div><label className="l" htmlFor="ar">Rol</label><select className="f" id="ar" name="rol"><option value="CALIDAD">Calidad / encargado RAD</option><option value="DIRECCION">Dirección o gerencia</option></select></div>
        </div>
      </FormAccion>
      <h2>Últimos movimientos</h2>
      <div className="tw"><table>
        <thead><tr><th>Fecha y hora</th><th>Qué</th><th>Quién</th></tr></thead>
        <tbody>{d.eventos.map((e) => <tr key={e.id}><td style={{ whiteSpace: "nowrap" }}>{fechaHora(e.fechaHora)}</td><td>{e.entidad} · {e.accion.replace(/_/g, " ")}</td><td>{e.usuarioId ? nombres.get(e.usuarioId) ?? "—" : "Sistema"}</td></tr>)}</tbody>
      </table></div>
    </>
  );
}
