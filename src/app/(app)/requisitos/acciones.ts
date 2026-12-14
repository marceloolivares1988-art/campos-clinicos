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
