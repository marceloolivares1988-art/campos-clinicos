import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import type { Rol } from "@prisma/client";
import { prisma } from "./db";
import { puede, type Modulo } from "./permisos";

const COOKIE = "cc_sesion";
const COOKIE_CTX = "cc_ctx"; // membresía elegida (id)
const DURACION_H = 12;

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

const MAX_INTENTOS = 5;
const BLOQUEO_MIN = 15;

/** Valida correo y clave. Tras 5 intentos fallidos la cuenta queda bloqueada 15 minutos. */
export async function verificarCredenciales(email: string, clave: string): Promise<{ usuario: NonNullable<Awaited<ReturnType<typeof prisma.usuario.findUnique>>> } | { error: string }> {
  const u = await prisma.usuario.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (u?.bloqueadoHasta && u.bloqueadoHasta > new Date()) {
    const min = Math.ceil((+u.bloqueadoHasta - Date.now()) / 60_000);
    return { error: `Demasiados intentos. Espera ${min} minuto${min === 1 ? "" : "s"} o recupera tu clave.` };
  }
  // Compara igual aunque no exista, para no revelar qué correos están registrados.
  const ok = await bcrypt.compare(clave, u?.passwordHash ?? "$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv");
  if (!u || !u.activo || !ok) {
    if (u) {
      const n = u.intentosFallidos + 1;
      await prisma.usuario.update({ where: { id: u.id }, data: n >= MAX_INTENTOS ? { intentosFallidos: 0, bloqueadoHasta: new Date(Date.now() + BLOQUEO_MIN * 60_000) } : { intentosFallidos: n } });
    }
    return { error: "El correo o la clave no coinciden." };
  }
  await prisma.usuario.update({ where: { id: u.id }, data: { intentosFallidos: 0, bloqueadoHasta: null, ultimoIngreso: new Date() } });
  return { usuario: u };
}

/** Clave nueva: al menos 10 caracteres, con letras y números. */
export function validarClaveNueva(clave: string, email?: string) {
  if (clave.length < 10) return "La clave debe tener al menos 10 caracteres.";
  if (!/[a-zA-ZñÑ]/.test(clave) || !/\d/.test(clave)) return "La clave debe tener letras y números.";
  if (email && clave.toLowerCase().includes(email.split("@")[0].toLowerCase())) return "La clave no puede contener tu correo.";
  return null;
}

/** Guarda una clave nueva y cierra las demás sesiones abiertas. */
export async function fijarClave(usuarioId: string, clave: string, mantenerSesionActual = true) {
  const c = await cookies();
  const t = c.get(COOKIE)?.value;
  await prisma.usuario.update({ where: { id: usuarioId }, data: { passwordHash: await bcrypt.hash(clave, 10), debeCambiarClave: false, intentosFallidos: 0, bloqueadoHasta: null } });
  await prisma.sesion.deleteMany({ where: { usuarioId, ...(mantenerSesionActual && t ? { NOT: { tokenHash: hash(t) } } : {}) } });
}

export const hashToken = hash;

export async function iniciarSesion(usuarioId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiraEn = new Date(Date.now() + DURACION_H * 3600_000);
  await prisma.sesion.create({ data: { tokenHash: hash(token), usuarioId, expiraEn } });
  const c = await cookies();
  c.set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", expires: expiraEn });
  c.delete(COOKIE_CTX);
}

export async function cerrarSesion() {
  const c = await cookies();
  const t = c.get(COOKIE)?.value;
  if (t) await prisma.sesion.deleteMany({ where: { tokenHash: hash(t) } });
  c.delete(COOKIE);
  c.delete(COOKIE_CTX);
}

export async function usuarioActual() {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const s = await prisma.sesion.findUnique({
    where: { tokenHash: hash(t) },
    include: {
      usuario: {
        include: {
          membresias: {
            where: { activo: true, prestador: { estado: { not: "SUSPENDIDO" } } },
            include: { prestador: true },
            orderBy: { prestador: { nombre: "asc" } },
          },
        },
      },
    },
  });
  if (!s || s.expiraEn < new Date() || !s.usuario.activo) return null;
  return s.usuario;
}

export type Contexto = {
  usuario: NonNullable<Awaited<ReturnType<typeof usuarioActual>>>;
  membresiaId: string;
  rol: Rol;
  prestador: { id: string; nombre: string; slug: string; estado: string };
  institucionId: string | null;
  alumnoId: string | null;
  servicioId: string | null;
};

export async function elegirContexto(membresiaId: string) {
  (await cookies()).set(COOKIE_CTX, membresiaId, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
}

/**
 * Devuelve el usuario y la membresía (prestador + rol) con que está trabajando.
 * La membresía siempre se valida contra la base: la cookie solo dice cuál eligió.
 */
export async function contexto(): Promise<Contexto> {
  const u = await usuarioActual();
  if (!u) redirect("/login");
  const elegido = (await cookies()).get(COOKIE_CTX)?.value;
  const m = u.membresias.find((x) => x.id === elegido) ?? (u.membresias.length === 1 ? u.membresias[0] : null);
  if (!m) redirect(u.esAdminRanvi && u.membresias.length === 0 ? "/admin" : "/elegir");
  return {
    usuario: u,
    membresiaId: m.id,
    rol: m.rol,
    prestador: { id: m.prestador.id, nombre: m.prestador.nombre, slug: m.prestador.slug, estado: m.prestador.estado },
    institucionId: m.institucionId,
    alumnoId: m.alumnoId,
    servicioId: m.servicioId,
  };
}

/** Exige que el rol actual tenga acceso al módulo; si no, lo manda a su inicio. */
export async function exigir(m: Modulo) {
  const ctx = await contexto();
  if (!puede(ctx.rol, m)) redirect("/");
  return ctx;
}

export async function exigirAdminRanvi() {
  const u = await usuarioActual();
  if (!u) redirect("/login");
  if (!u.esAdminRanvi) redirect("/");
  return u;
}
