"use server";
import { invitar } from "@/lib/usuarios";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { exigirAdminRanvi } from "@/lib/auth";
import { auditar, conPrestador, prisma } from "@/lib/db";

const PUNTOS_DP42 = ["Dirección o gerencia", "PQ (pabellón)", "Medicina", "Pediatría", "Obstetricia", "Urgencia"];

const Datos = z.object({
  nombre: z.string().trim().min(3, "Escribe el nombre del prestador."),
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$/, "La dirección corta solo lleva letras minúsculas, números y guiones (3 a 40)."),
  tipo: z.string().trim().min(2),
  adminNombre: z.string().trim().min(3, "Escribe el nombre de quien lo administrará."),
  adminEmail: z.string().trim().toLowerCase().email("El correo no es válido."),
});

export type Resultado = { error?: string; ok?: string; clave?: string } | null;

export async function crearPrestador(_: Resultado, fd: FormData): Promise<Resultado> {
  const admin = await exigirAdminRanvi();
  const d = Datos.safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: d.error.issues[0].message };
  if (await prisma.prestador.findUnique({ where: { slug: d.data.slug } })) return { error: "Esa dirección corta ya está en uso." };

  const p = await prisma.prestador.create({ data: { nombre: d.data.nombre, slug: d.data.slug, tipo: d.data.tipo } });
  let clave: string | undefined;
  let u = await prisma.usuario.findUnique({ where: { email: d.data.adminEmail } });
  if (!u) {
    clave = randomBytes(9).toString("base64url");
    u = await prisma.usuario.create({ data: { email: d.data.adminEmail, nombre: d.data.adminNombre, passwordHash: await bcrypt.hash(clave, 10), debeCambiarClave: true } });
  }
  await prisma.membresia.create({ data: { usuarioId: u.id, prestadorId: p.id, rol: "CALIDAD" } });
  await conPrestador(p.id, async (tx) => {
    // Los 6 puntos de verificación DP 4.2 vienen creados; Calidad agrega el resto de los servicios.
    await tx.servicio.createMany({ data: PUNTOS_DP42.map((nombre, i) => ({ prestadorId: p.id, nombre, esPuntoVerificacion: true, esDireccion: i === 0 })) });
    await auditar(tx, { prestadorId: p.id, entidad: "prestador", entidadId: p.id, accion: "crear", usuarioId: admin.id, despues: d.data });
  });
  await invitar({ prestadorId: p.id, email: d.data.adminEmail, nombre: u.nombre, rol: "CALIDAD", clave });
  return { ok: `${p.nombre} quedó creado. ${d.data.adminEmail} entra como Calidad.`, clave };
}
