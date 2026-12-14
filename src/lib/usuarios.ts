import "server-only";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Prisma, Rol } from "@prisma/client";
import { conPrestador, prisma } from "./db";
import { armarCorreo, enviarCorreo } from "./correo";
import { NOMBRE_ROL } from "./permisos";

/**
 * Da acceso a una persona en un prestador. Si no tenía cuenta, la crea con una
 * clave temporal que se devuelve una sola vez y se le envía por correo.
 */
export async function darAcceso(datos: { email: string; nombre: string; prestadorId: string; rol: Rol; extra?: Partial<Prisma.MembresiaUncheckedCreateInput> }) {
  let clave: string | undefined;
  let u = await prisma.usuario.findUnique({ where: { email: datos.email } });
  if (!u) {
    clave = randomBytes(9).toString("base64url");
    u = await prisma.usuario.create({ data: { email: datos.email, nombre: datos.nombre, passwordHash: await bcrypt.hash(clave, 10), debeCambiarClave: true } });
  }
  const m = await prisma.membresia.upsert({
    where: { usuarioId_prestadorId_rol: { usuarioId: u.id, prestadorId: datos.prestadorId, rol: datos.rol } },
    update: { activo: true, ...datos.extra },
    create: { usuarioId: u.id, prestadorId: datos.prestadorId, rol: datos.rol, ...datos.extra },
  });
  await invitar({ prestadorId: datos.prestadorId, email: datos.email, nombre: datos.nombre, rol: datos.rol, clave });
  return { usuario: u, membresia: m, clave };
}

/**
 * Correo de invitación. La clave temporal va solo en el correo: no queda guardada
 * en ninguna parte (en la cola solo se registra que se envió la invitación).
 */
export async function invitar(o: { prestadorId: string; email: string; nombre: string; rol: Rol; clave?: string }) {
  const p = await prisma.prestador.findUnique({ where: { id: o.prestadorId }, select: { nombre: true } });
  if (!p) return;
  const c = armarCorreo({
    prestador: p.nombre,
    asunto: `Tienes acceso a Campos Clínicos de ${p.nombre}`,
    cuerpo: `Hola ${o.nombre.split(" ")[0]}:\n\nTe dieron acceso al sistema de Campos Clínicos de ${p.nombre} como ${NOMBRE_ROL[o.rol].toLowerCase()}.\n\n${o.clave ? `Entra con tu correo ${o.email} y esta clave temporal: ${o.clave}\nNo la compartas con nadie.` : `Entra con tu correo ${o.email} y la clave que ya usas.`}`,
    boton: "Entrar a Campos Clínicos",
    ruta: "/login",
  });
  const r = await enviarCorreo({ para: [o.email], asunto: c.asunto, html: c.html, texto: c.texto });
  await conPrestador(o.prestadorId, (tx) => tx.notificacion.create({ data: {
    prestadorId: o.prestadorId, destinatario: `correo:${o.email}`, canal: "correo", evento: `Invitación como ${NOMBRE_ROL[o.rol]}`,
    enlace: "/login", estado: r.estado, detalle: r.detalle, enviadaEn: r.estado === "enviado" ? new Date() : null,
  } })).catch((e) => console.error("invitación", e));
}

export const textoClave = (email: string, clave?: string) =>
  clave ? ` Clave temporal de ${email}: ${clave} (cópiala ahora, no se vuelve a mostrar).` : ` ${email} ya tenía cuenta y ahora tiene acceso.`;
