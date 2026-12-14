"use server";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { fijarClave, hashToken, validarClaveNueva } from "@/lib/auth";
import { armarCorreo, enviarCorreo, hayServicioCorreo } from "@/lib/correo";

const VALIDEZ_MIN = 60;

/** Envía un enlace de un solo uso. La respuesta es la misma exista o no el correo. */
export async function pedirEnlace(_: string | null, fd: FormData): Promise<string | null> {
  const e = z.string().trim().toLowerCase().email().safeParse(fd.get("email"));
  if (!e.success) return "error:Escribe un correo válido.";
  if (!hayServicioCorreo()) return "error:El envío de correos aún no está configurado. Pide a Calidad que te dé una clave temporal.";
  const u = await prisma.usuario.findUnique({ where: { email: e.data } });
  if (u?.activo) {
    // Máximo 3 enlaces por hora para la misma cuenta.
    const recientes = await prisma.recuperacionClave.count({ where: { usuarioId: u.id, creadaEn: { gte: new Date(Date.now() - 3600_000) } } });
    if (recientes < 3) {
      const token = randomBytes(32).toString("base64url");
      await prisma.recuperacionClave.create({ data: { usuarioId: u.id, tokenHash: hashToken(token), expiraEn: new Date(Date.now() + VALIDEZ_MIN * 60_000) } });
      const c = armarCorreo({
        prestador: "Campos Clínicos",
        asunto: "Crea una clave nueva para Campos Clínicos",
        cuerpo: `Hola ${u.nombre.split(" ")[0]}:\n\nPediste crear una clave nueva. El enlace sirve una sola vez y vence en ${VALIDEZ_MIN} minutos.\n\nSi no fuiste tú, ignora este correo: tu clave actual sigue igual.`,
        boton: "Crear clave nueva",
        ruta: `/recuperar/${token}`,
      });
      await enviarCorreo({ para: [u.email], asunto: c.asunto, html: c.html, texto: c.texto });
    }
  }
  return "ok:Si el correo está registrado, te llegará un enlace en unos minutos. Revisa también la carpeta de spam.";
}

export async function crearClave(token: string, _: string | null, fd: FormData): Promise<string | null> {
  const r = await prisma.recuperacionClave.findUnique({ where: { tokenHash: hashToken(token) }, include: { usuario: true } });
  if (!r || r.usadoEn || r.expiraEn < new Date() || !r.usuario.activo) return "El enlace venció o ya se usó. Pide uno nuevo.";
  const nueva = String(fd.get("nueva") ?? ""), repetir = String(fd.get("repetir") ?? "");
  if (nueva !== repetir) return "Las dos claves no coinciden.";
  const malo = validarClaveNueva(nueva, r.usuario.email);
  if (malo) return malo;
  await prisma.recuperacionClave.update({ where: { id: r.id }, data: { usadoEn: new Date() } });
  await fijarClave(r.usuarioId, nueva, false);
  redirect("/login?clave=ok");
}
