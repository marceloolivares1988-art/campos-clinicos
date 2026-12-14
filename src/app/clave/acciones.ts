"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { fijarClave, usuarioActual, validarClaveNueva } from "@/lib/auth";

export async function cambiarClave(_: string | null, fd: FormData): Promise<string | null> {
  const u = await usuarioActual();
  if (!u) redirect("/login");
  const actual = String(fd.get("actual") ?? ""), nueva = String(fd.get("nueva") ?? ""), repetir = String(fd.get("repetir") ?? "");
  if (!(await bcrypt.compare(actual, u.passwordHash))) return "La clave actual no es correcta.";
  if (nueva !== repetir) return "Las dos claves nuevas no coinciden.";
  if (nueva === actual) return "La clave nueva debe ser distinta de la actual.";
  const malo = validarClaveNueva(nueva, u.email);
  if (malo) return malo;
  await fijarClave(u.id, nueva);
  redirect("/");
}
