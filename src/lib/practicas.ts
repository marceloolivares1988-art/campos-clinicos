import "server-only";
import type { EstadoPractica, Prisma } from "@prisma/client";
import type { Contexto } from "./auth";
import { auditar, type Tx } from "./db";
import { ESTADO_PRACTICA } from "./formato";

/** Estados en que el flujo documental todavía puede mover la práctica. */
const DOCUMENTALES: EstadoPractica[] = ["INSCRITO", "DOCUMENTACION_PENDIENTE", "EN_REVISION", "HABILITADO"];
/** Estados que ocupan cupo. */
export const OCUPAN_CUPO: EstadoPractica[] = ["INSCRITO", "DOCUMENTACION_PENDIENTE", "EN_REVISION", "HABILITADO", "EN_PRACTICA"];

/** Requisitos que aplican a una práctica: los de todos los servicios y los de sus servicios de rotación. */
export async function requisitosDe(tx: Tx, servicios: string[]) {
  const todos = await tx.requisito.findMany({ orderBy: [{ obligatorio: "desc" }, { nombre: "asc" }] });
  return todos.filter((r) => r.serviciosIds.length === 0 || r.serviciosIds.some((s) => servicios.includes(s)));
}

/**
 * Recalcula el estado de la práctica según sus documentos (flujo A del documento de ruta):
 * falta algo → documentación pendiente; todo subido → en revisión; todo aprobado → habilitado.
 * Un rechazo la devuelve a documentación pendiente.
 */
export async function recalcularEstado(tx: Tx, prestadorId: string, practicaId: string, usuarioId?: string) {
  const p = await tx.practica.findUniqueOrThrow({ where: { id: practicaId }, include: { alumno: true } });
  if (!DOCUMENTALES.includes(p.estado)) return p.estado;
  const reqs = (await requisitosDe(tx, p.servicios)).filter((r) => r.obligatorio);
  const docs = await tx.documentoAlumno.findMany({ where: { practicaId, vigente: true } });
  const de = (id: string) => docs.find((d) => d.requisitoId === id);
  let nuevo: EstadoPractica;
  if (reqs.some((r) => de(r.id)?.estado === "RECHAZADO") || reqs.some((r) => !de(r.id))) nuevo = "DOCUMENTACION_PENDIENTE";
  else if (reqs.every((r) => de(r.id)?.estado === "APROBADO")) nuevo = "HABILITADO";
  else nuevo = "EN_REVISION";
  if (nuevo === p.estado) return nuevo;

  await tx.practica.update({ where: { id: practicaId }, data: { estado: nuevo } });
  await auditar(tx, { prestadorId, entidad: "practica", entidadId: practicaId, accion: "cambio_estado", usuarioId, antes: { estado: p.estado }, despues: { estado: nuevo } });

  // Avisos del flujo (se envían por correo en la fase 4).
  const avisos: Prisma.NotificacionCreateManyInput[] = [];
  if (nuevo === "EN_REVISION") avisos.push({ prestadorId, destinatario: `servicio:${p.servicios.join(",")}`, canal: "sistema", evento: `Documentos completos de ${p.alumno.nombre}: listos para revisar` });
  if (nuevo === "DOCUMENTACION_PENDIENTE" && p.estado === "EN_REVISION") avisos.push({ prestadorId, destinatario: `institucion:${p.alumno.institucionId}`, canal: "sistema", evento: `Documentos rechazados de ${p.alumno.nombre}: hay que corregirlos` });
  if (nuevo === "HABILITADO") avisos.push({ prestadorId, destinatario: `institucion:${p.alumno.institucionId}`, canal: "sistema", evento: `${p.alumno.nombre} quedó habilitado para su práctica` });
  if (avisos.length) await tx.notificacion.createMany({ data: avisos });
  return nuevo;
}

/** Ocupación de cada cupo: prácticas activas que lo tomaron. */
export async function ocupacionCupos(tx: Tx) {
  const cupos = await tx.cupo.findMany({
    include: {
      servicio: true,
      instituciones: { include: { institucion: true } },
      _count: { select: { practicas: { where: { practica: { estado: { in: OCUPAN_CUPO } } } } } },
    },
    orderBy: [{ servicio: { nombre: "asc" } }, { carrera: "asc" }],
  });
  return cupos.map((c) => {
    const usados = c._count.practicas;
    const capacidad = c.cantidad * c.alumnosPorCupo;
    return { ...c, usados, capacidad, libres: Math.max(0, capacidad - usados) };
  });
}

/** Quién puede ver una práctica dentro de su prestador. */
export function puedeVerPractica(ctx: Contexto, p: { servicios: string[]; alumno: { id: string; institucionId: string } }) {
  switch (ctx.rol) {
    case "CALIDAD":
    case "DIRECCION":
      return true;
    case "JEFE_SERVICIO":
    case "SERVICIO_DESTINO":
      return !!ctx.servicioId && p.servicios.includes(ctx.servicioId);
    case "INSTITUCION":
      return p.alumno.institucionId === ctx.institucionId;
    case "ALUMNO":
      return p.alumno.id === ctx.alumnoId;
  }
}

/** Revisan documentos: Calidad y el servicio de destino de la práctica. */
export const puedeRevisar = (ctx: Contexto, servicios: string[]) =>
  ctx.rol === "CALIDAD" || (ctx.rol === "SERVICIO_DESTINO" && !!ctx.servicioId && servicios.includes(ctx.servicioId));

export const etiquetaEstado = (e: EstadoPractica) => ESTADO_PRACTICA[e][0];
