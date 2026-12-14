import "server-only";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Prisma, Rol } from "@prisma/client";
import { prisma } from "./db";

/**
 * Da acceso a una persona en un prestador. Si no tenía cuenta, la crea con una
 * clave temporal que se devuelve una sola vez (en la fase 4 se envía por correo).
 */
export async function darAcceso(datos: { email: string; nombre: string; prestadorId: string; rol: Rol; extra?: Partial<Prisma.MembresiaUncheckedCreateInput> }) {
  let clave: string | undefined;
  let u = await prisma.usuario.findUnique({ where: { email: datos.email } });
  if (!u) {
    clave = randomBytes(9).toString("base64url");
    u = await prisma.usuario.create({ data: { email: datos.email, nombre: datos.nombre, passwordHash: await bcrypt.hash(clave, 10) } });
  }
  const m = await prisma.membresia.upsert({
    where: { usuarioId_prestadorId_rol: { usuarioId: u.id, prestadorId: datos.prestadorId, rol: datos.rol } },
    update: { activo: true, ...datos.extra },
    create: { usuarioId: u.id, prestadorId: datos.prestadorId, rol: datos.rol, ...datos.extra },
  });
  return { usuario: u, membresia: m, clave };
}

export const textoClave = (email: string, clave?: string) =>
  clave ? ` Clave temporal de ${email}: ${clave} (cópiala ahora, no se vuelve a mostrar).` : ` ${email} ya tenía cuenta y ahora tiene acceso.`;
