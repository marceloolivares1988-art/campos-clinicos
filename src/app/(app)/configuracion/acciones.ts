"use server";
import { invitar } from "@/lib/usuarios";
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Rol } from "@prisma/client";
import { exigir } from "@/lib/auth";
import { auditar, conPrestador, prisma } from "@/lib/db";

const Datos = z.object({
  nombre: z.string().trim().min(3, "Escribe el nombre completo."),
  email: z.string().trim().toLowerCase().email("El correo no es válido."),
  rol: z.enum([Rol.CALIDAD, Rol.JEFE_SERVICIO, Rol.SERVICIO_DESTINO, Rol.DIRECCION]),
});

export type Resultado = { error?: string; clave?: string; email?: string } | null;

/** Calidad agrega a una persona de su propio prestador. Las instituciones y alumnos se invitan desde sus módulos (fase 2). */
export async function agregarUsuario(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("configuracion");
  const d = Datos.safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: d.error.issues[0].message };
  let clave: string | undefined;
  let usuario = await prisma.usuario.findUnique({ where: { email: d.data.email } });
  if (!usuario) {
    clave = randomBytes(9).toString("base64url");
    usuario = await prisma.usuario.create({ data: { email: d.data.email, nombre: d.data.nombre, passwordHash: await bcrypt.hash(clave, 10), debeCambiarClave: true } });
  }
  const ya = await prisma.membresia.findUnique({ where: { usuarioId_prestadorId_rol: { usuarioId: usuario.id, prestadorId: ctx.prestador.id, rol: d.data.rol } } });
  if (ya) return { error: "Esa persona ya tiene ese rol en este prestador." };
  const m = await prisma.membresia.create({ data: { usuarioId: usuario.id, prestadorId: ctx.prestador.id, rol: d.data.rol } });
  await conPrestador(ctx.prestador.id, (tx) =>
    auditar(tx, { prestadorId: ctx.prestador.id, entidad: "membresia", entidadId: m.id, accion: "crear", usuarioId: ctx.usuario.id, despues: { email: d.data.email, rol: d.data.rol } }),
  );
  await invitar({ prestadorId: ctx.prestador.id, email: d.data.email, nombre: usuario.nombre, rol: d.data.rol, clave });
  revalidatePath("/configuracion");
  return { clave, email: d.data.email };
}

export async function quitarAcceso(fd: FormData) {
  const ctx = await exigir("configuracion");
  const id = String(fd.get("id"));
  const m = await prisma.membresia.findFirst({ where: { id, prestadorId: ctx.prestador.id } });
  if (!m || m.id === ctx.membresiaId) return; // no te puedes quitar a ti mismo
  await prisma.membresia.update({ where: { id: m.id }, data: { activo: false } });
  await conPrestador(ctx.prestador.id, (tx) =>
    auditar(tx, { prestadorId: ctx.prestador.id, entidad: "membresia", entidadId: m.id, accion: "desactivar", usuarioId: ctx.usuario.id }),
  );
  revalidatePath("/configuracion");
}
