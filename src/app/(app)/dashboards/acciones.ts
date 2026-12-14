"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";

const Dim = z.enum(["servicio", "carrera", "inst", "estado", "mes", "punto"]);
const Config = z.object({
  t: z.string().trim().max(120).nullish(),
  meas: z.enum(["alumnos", "dias", "horas", "pend", "cum"]),
  dim: Dim.nullable(),
  split: Dim.nullish(),
  fdim: Dim.nullish(),
  fval: z.string().max(200).nullish(),
  type: z.enum(["barras", "columnas", "lineas", "tabla", "numero"]),
});

/** Guarda un gráfico al comienzo del panel personal. */
export async function guardarGrafico(c: unknown) {
  const ctx = await exigir("dashboards");
  const d = Config.safeParse(c);
  if (!d.success) return { error: "El gráfico no es válido." };
  await conPrestador(ctx.prestador.id, async (tx) => {
    const n = await tx.panelGrafico.count({ where: { usuarioId: ctx.usuario.id } });
    if (n >= 24) throw new Error("lleno");
    const primero = await tx.panelGrafico.findFirst({ where: { usuarioId: ctx.usuario.id }, orderBy: { orden: "asc" } });
    await tx.panelGrafico.create({ data: { prestadorId: ctx.prestador.id, usuarioId: ctx.usuario.id, orden: (primero?.orden ?? 0) - 1, config: d.data } });
  }).catch(() => null);
  revalidatePath("/dashboards");
  return { ok: "Guardado en tu panel." };
}

export async function quitarGrafico(id: string) {
  const ctx = await exigir("dashboards");
  await conPrestador(ctx.prestador.id, (tx) => tx.panelGrafico.deleteMany({ where: { id, usuarioId: ctx.usuario.id } }));
  revalidatePath("/dashboards");
}
