"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { auditar, conPrestador } from "@/lib/db";
import type { Resultado } from "@/components/FormAccion";

const Req = z.object({
  nombre: z.string().trim().min(3, "Escribe el nombre del requisito."),
  origen: z.enum(["pauta", "hospital"]),
  obligatorio: z.string().optional(),
  vigenciaDias: z.string().optional(),
  servicios: z.array(z.string().uuid()),
});

export async function crearRequisito(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("requisitos");
  const d = Req.safeParse({ ...Object.fromEntries(fd), servicios: fd.getAll("servicios") });
  if (!d.success) return { error: d.error.issues[0].message };
  await conPrestador(ctx.prestador.id, async (tx) => {
    const r = await tx.requisito.create({ data: { prestadorId: ctx.prestador.id, nombre: d.data.nombre, origen: d.data.origen, obligatorio: d.data.obligatorio === "on", vigenciaDias: d.data.vigenciaDias ? Number(d.data.vigenciaDias) : null, serviciosIds: d.data.servicios } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "requisito", entidadId: r.id, accion: "crear", usuarioId: ctx.usuario.id, despues: d.data });
  });
  revalidatePath("/requisitos");
  return { ok: `Requisito “${d.data.nombre}” agregado.` };
}

export async function cambiarObligatorio(fd: FormData) {
  const ctx = await exigir("requisitos");
  const id = String(fd.get("id"));
  await conPrestador(ctx.prestador.id, async (tx) => {
    const r = await tx.requisito.findUnique({ where: { id } });
    if (!r) return;
    await tx.requisito.update({ where: { id }, data: { obligatorio: !r.obligatorio } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "requisito", entidadId: id, accion: "editar", usuarioId: ctx.usuario.id, antes: { obligatorio: r.obligatorio }, despues: { obligatorio: !r.obligatorio } });
  });
  revalidatePath("/requisitos");
}

// ---------- Actividades permitidas por carrera y nivel (DP 4.2, elementos medibles 1 y 2) ----------

const Act = z.object({
  carrera: z.string().trim().min(2, "Elige la carrera."),
  nivel: z.string().trim().min(2, "Escribe el nivel, por ejemplo Internado o 4.º año."),
  procedimientos: z.string().trim().min(3, "Escribe al menos una actividad."),
  nivelSupervision: z.string().trim().min(2, "Elige el nivel de supervisión."),
});

/** Agrega una o varias actividades (una por línea) para una carrera y nivel. */
export async function crearActividades(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("requisitos");
  const d = Act.safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: d.error.issues[0].message };
  const lista = [...new Set(d.data.procedimientos.split("\n").map((x) => x.trim()).filter((x) => x.length >= 3))];
  if (!lista.length) return { error: "Escribe al menos una actividad." };
  if (lista.length > 50) return { error: "Agrega hasta 50 actividades a la vez." };
  await conPrestador(ctx.prestador.id, async (tx) => {
    await tx.actividadPermitida.createMany({ data: lista.map((procedimiento) => ({ prestadorId: ctx.prestador.id, carrera: d.data.carrera, nivel: d.data.nivel, procedimiento, nivelSupervision: d.data.nivelSupervision })) });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "actividad", entidadId: ctx.prestador.id, accion: "crear", usuarioId: ctx.usuario.id, despues: { carrera: d.data.carrera, nivel: d.data.nivel, actividades: lista, nivelSupervision: d.data.nivelSupervision } });
  });
  revalidatePath("/requisitos");
  return { ok: `${lista.length} actividad${lista.length === 1 ? "" : "es"} agregada${lista.length === 1 ? "" : "s"} para ${d.data.carrera} · ${d.data.nivel}.` };
}

export async function cambiarSupervision(fd: FormData) {
  const ctx = await exigir("requisitos");
  const id = String(fd.get("id")), nivel = String(fd.get("nivelSupervision") ?? "").trim();
  if (!nivel) return;
  await conPrestador(ctx.prestador.id, async (tx) => {
    const a = await tx.actividadPermitida.findUnique({ where: { id } });
    if (!a) return;
    await tx.actividadPermitida.update({ where: { id }, data: { nivelSupervision: nivel } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "actividad", entidadId: id, accion: "editar", usuarioId: ctx.usuario.id, antes: { nivelSupervision: a.nivelSupervision }, despues: { nivelSupervision: nivel } });
  });
  revalidatePath("/requisitos");
}

export async function quitarActividad(fd: FormData) {
  const ctx = await exigir("requisitos");
  const id = String(fd.get("id"));
  await conPrestador(ctx.prestador.id, async (tx) => {
    const a = await tx.actividadPermitida.findUnique({ where: { id } });
    if (!a) return;
    await tx.actividadPermitida.delete({ where: { id } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "actividad", entidadId: id, accion: "quitar", usuarioId: ctx.usuario.id, antes: { carrera: a.carrera, nivel: a.nivel, procedimiento: a.procedimiento } });
  });
  revalidatePath("/requisitos");
}
