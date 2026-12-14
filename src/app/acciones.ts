"use server";
import { redirect } from "next/navigation";
import { cerrarSesion, elegirContexto, usuarioActual } from "@/lib/auth";

export async function salir() {
  await cerrarSesion();
  redirect("/login");
}

/** Cambia de prestador o rol. Solo acepta membresías del propio usuario. */
export async function cambiarContexto(fd: FormData) {
  const u = await usuarioActual();
  if (!u) redirect("/login");
  const id = String(fd.get("m") ?? "");
  if (!u.membresias.some((m) => m.id === id)) redirect("/elegir");
  await elegirContexto(id);
  redirect("/");
}
