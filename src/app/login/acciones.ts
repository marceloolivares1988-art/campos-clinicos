"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { iniciarSesion, verificarCredenciales } from "@/lib/auth";

const Datos = z.object({ email: z.string().trim().email(), clave: z.string().min(1) });

export async function entrar(_: string | null, fd: FormData): Promise<string | null> {
  const d = Datos.safeParse({ email: fd.get("email"), clave: fd.get("clave") });
  if (!d.success) return "Escribe tu correo y tu clave.";
  const u = await verificarCredenciales(d.data.email, d.data.clave);
  if (!u) return "El correo o la clave no coinciden.";
  await iniciarSesion(u.id);
  redirect("/");
}
