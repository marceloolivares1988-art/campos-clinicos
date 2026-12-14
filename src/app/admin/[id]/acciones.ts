"use server";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigirAdminRanvi } from "@/lib/auth";
import { auditar, conPrestador, prisma } from "@/lib/db";
import { darAcceso, invitar, textoClave } from "@/lib/usuarios";
import type { Resultado } from "@/components/FormAccion";

const Edicion = z.object({
  id: z.string().uuid(),
  nombre: z.string().trim().min(3, "Escribe el nombre del prestador."),
  tipo: z.string().trim().min(2),
  estado: z.enum(["ACTIVO", "EN_IMPLEMENTACION", "SUSPENDIDO"]),
});

export async function editarPrestador(_: Resultado, fd: FormData): Promise<Resultado> {
  const admin = await exigirAdminRanvi();
  const d = Edicion.safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: d.error.issues[0].message };
  const antes = await prisma.prestador.findUnique({ where: { id: d.data.id } });
  if (!antes) return { error: "No se encontró el prestador." };
  await prisma.prestador.update({ where: { id: d.data.id }, data: { nombre: d.data.nombre, tipo: d.data.tipo, estado: d.data.estado } });
  // Suspender cierra todas las sesiones de quienes solo trabajan en ese prestador.
  if (d.data.estado === "SUSPENDIDO" && antes.estado !== "SUSPENDIDO") {
    const ms = await prisma.membresia.findMany({ where: { prestadorId: d.data.id }, select: { usuarioId: true } });
    await prisma.sesion.deleteMany({ where: { usuarioId: { in: ms.map((m) => m.usuarioId) }, usuario: { esAdminRanvi: false, membresias: { every: { OR: [{ prestadorId: d.data.id }, { activo: false }] } } } } });
  }
  await conPrestador(d.data.id, (tx) => auditar(tx, { prestadorId: d.data.id, entidad: "prestador", entidadId: d.data.id, accion: "editar", usuarioId: admin.id, antes: { nombre: antes.nombre, tipo: antes.tipo, estado: antes.estado }, despues: d.data }));
  revalidatePath(`/admin/${d.data.id}`);
  revalidatePath("/admin");
  return { ok: d.data.estado === "SUSPENDIDO" ? "Prestador suspendido: nadie de ese prestador puede entrar." : "Cambios guardados." };
}

const Acceso = z.object({
  prestadorId: z.string().uuid(),
  nombre: z.string().trim().min(3, "Escribe el nombre."),
  email: z.string().trim().toLowerCase().email("El correo no es válido."),
  rol: z.enum(["CALIDAD", "DIRECCION"]),
});

export async function agregarAcceso(_: Resultado, fd: FormData): Promise<Resultado> {
  const admin = await exigirAdminRanvi();
  const d = Acceso.safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: d.error.issues[0].message };
  const acc = await darAcceso({ email: d.data.email, nombre: d.data.nombre, prestadorId: d.data.prestadorId, rol: d.data.rol });
  await conPrestador(d.data.prestadorId, (tx) => auditar(tx, { prestadorId: d.data.prestadorId, entidad: "membresia", entidadId: acc.membresia.id, accion: "crear", usuarioId: admin.id, despues: { email: d.data.email, rol: d.data.rol } }));
  revalidatePath(`/admin/${d.data.prestadorId}`);
  return { ok: `Acceso creado.${textoClave(d.data.email, acc.clave)}` };
}

/** Clave temporal nueva para alguien que no puede entrar. Se muestra una vez y se envía por correo. */
export async function reiniciarClave(_: Resultado, fd: FormData): Promise<Resultado> {
  const admin = await exigirAdminRanvi();
  const m = await prisma.membresia.findUnique({ where: { id: String(fd.get("membresiaId")) }, include: { usuario: true } });
  if (!m) return { error: "No se encontró el acceso." };
  if (m.usuario.esAdminRanvi) return { error: "Las cuentas de Admin Ranvi cambian su clave ellas mismas." };
  const clave = randomBytes(9).toString("base64url");
  await prisma.usuario.update({ where: { id: m.usuarioId }, data: { passwordHash: await bcrypt.hash(clave, 10), debeCambiarClave: true, intentosFallidos: 0, bloqueadoHasta: null } });
  await prisma.sesion.deleteMany({ where: { usuarioId: m.usuarioId } });
  await invitar({ prestadorId: m.prestadorId, email: m.usuario.email, nombre: m.usuario.nombre, rol: m.rol, clave });
  await conPrestador(m.prestadorId, (tx) => auditar(tx, { prestadorId: m.prestadorId, entidad: "usuario", entidadId: m.usuarioId, accion: "reiniciar_clave", usuarioId: admin.id }));
  return { ok: `Clave temporal de ${m.usuario.email}: ${clave} (cópiala ahora, no se vuelve a mostrar; también se le envió por correo si el correo está configurado).` };
}

export async function cambiarAcceso(fd: FormData) {
  const admin = await exigirAdminRanvi();
  const m = await prisma.membresia.findUnique({ where: { id: String(fd.get("membresiaId")) } });
  if (!m) return;
  await prisma.membresia.update({ where: { id: m.id }, data: { activo: !m.activo } });
  await conPrestador(m.prestadorId, (tx) => auditar(tx, { prestadorId: m.prestadorId, entidad: "membresia", entidadId: m.id, accion: m.activo ? "desactivar" : "activar", usuarioId: admin.id }));
  revalidatePath(`/admin/${m.prestadorId}`);
}
