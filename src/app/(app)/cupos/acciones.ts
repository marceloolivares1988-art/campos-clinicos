"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { auditar, conPrestador } from "@/lib/db";
import type { Resultado } from "@/components/FormAccion";

const Servicio = z.object({ nombre: z.string().trim().min(2, "Escribe el nombre del servicio."), punto: z.string().optional() });

export async function crearServicio(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("cupos");
  const d = Servicio.safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: d.error.issues[0].message };
  const r = await conPrestador(ctx.prestador.id, async (tx) => {
    if (await tx.servicio.findFirst({ where: { nombre: { equals: d.data.nombre, mode: "insensitive" } } })) return false;
    const s = await tx.servicio.create({ data: { prestadorId: ctx.prestador.id, nombre: d.data.nombre, esPuntoVerificacion: d.data.punto === "on" } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "servicio", entidadId: s.id, accion: "crear", usuarioId: ctx.usuario.id, despues: d.data });
    return true;
  });
  if (!r) return { error: "Ya existe un servicio con ese nombre." };
  revalidatePath("/cupos");
  return { ok: `Servicio ${d.data.nombre} agregado.` };
}

const Cupo = z.object({
  periodo: z.string().trim().regex(/^\d{4}-[12]$/, "El período va como AAAA-1 o AAAA-2."),
  servicioId: z.string().uuid("Elige el servicio."),
  carrera: z.string().min(2, "Elige la carrera."),
  nivel: z.string().trim().min(2, "Escribe el nivel (ej.: Internado, 4.º año)."),
  cantidad: z.coerce.number().int().min(1, "La cantidad de cupos debe ser 1 o más.").max(200),
  alumnosPorCupo: z.coerce.number().int().min(1).max(10),
  instituciones: z.array(z.string().uuid()).min(1, "Marca al menos una institución con acceso."),
});

export async function crearCupo(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("cupos");
  const d = Cupo.safeParse({ ...Object.fromEntries(fd), instituciones: fd.getAll("instituciones") });
  if (!d.success) return { error: d.error.issues[0].message };
  const { instituciones, ...datos } = d.data;
  await conPrestador(ctx.prestador.id, async (tx) => {
    const c = await tx.cupo.create({ data: { prestadorId: ctx.prestador.id, ...datos } });
    await tx.cupoInstitucion.createMany({ data: instituciones.map((institucionId) => ({ cupoId: c.id, institucionId, prestadorId: ctx.prestador.id })) });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "cupo", entidadId: c.id, accion: "crear", usuarioId: ctx.usuario.id, despues: d.data });
  });
  revalidatePath("/cupos");
  return { ok: "Cupo creado. Las instituciones marcadas ya pueden inscribir alumnos en él." };
}

export async function eliminarCupo(fd: FormData) {
  const ctx = await exigir("cupos");
  const id = String(fd.get("id"));
  await conPrestador(ctx.prestador.id, async (tx) => {
    const c = await tx.cupo.findUnique({ where: { id }, include: { _count: { select: { practicas: true } } } });
    if (!c || c._count.practicas > 0) return;
    await tx.cupo.delete({ where: { id } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "cupo", entidadId: id, accion: "eliminar", usuarioId: ctx.usuario.id, antes: c });
  });
  revalidatePath("/cupos");
}
