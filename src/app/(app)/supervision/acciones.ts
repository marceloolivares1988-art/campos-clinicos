"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { auditar, conPrestador } from "@/lib/db";
import { guardarBytes } from "@/lib/archivos";
import { fecha, fechaHora } from "@/lib/formato";
import { NOMBRE_ROL } from "@/lib/permisos";
import { crearPdf } from "@/lib/pdf";
import { puedeVerPractica } from "@/lib/practicas";
import type { Resultado } from "@/components/FormAccion";

const Pauta = z.object({
  nombre: z.string().trim().min(3, "Escribe el nombre de la pauta."),
  items: z.string().transform((t) => t.split("\n").map((x) => x.trim()).filter(Boolean)).pipe(z.array(z.string()).min(1, "Escribe al menos un ítem (uno por línea).")),
  puntos: z.array(z.string().uuid()),
});

/** Flujo C, paso 1: Calidad carga la pauta y la asocia a puntos de verificación. */
export async function crearPauta(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("supervision");
  if (ctx.rol !== "CALIDAD") return { error: "Solo Calidad crea pautas." };
  const d = Pauta.safeParse({ nombre: fd.get("nombre"), items: fd.get("items") ?? "", puntos: fd.getAll("puntos") });
  if (!d.success) return { error: d.error.issues[0].message };
  await conPrestador(ctx.prestador.id, async (tx) => {
    const previa = await tx.pautaSupervision.findFirst({ where: { nombre: d.data.nombre }, orderBy: { version: "desc" } });
    const p = await tx.pautaSupervision.create({ data: { prestadorId: ctx.prestador.id, nombre: d.data.nombre, version: (previa?.version ?? 0) + 1, items: d.data.items, puntosVerificacionIds: d.data.puntos } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "pauta", entidadId: p.id, accion: "crear", usuarioId: ctx.usuario.id, despues: d.data });
  });
  revalidatePath("/supervision");
  return { ok: `Pauta “${d.data.nombre}” guardada.` };
}

/** Flujo C, pasos 3 y 4: el jefe de servicio (o Calidad) aplica la pauta; al cerrarla se genera el PDF firmado. */
export async function cerrarEvaluacion(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("supervision");
  if (ctx.rol !== "JEFE_SERVICIO" && ctx.rol !== "CALIDAD") return { error: "Solo el jefe de servicio o Calidad aplican pautas." };
  const practicaId = String(fd.get("practicaId")), pautaId = String(fd.get("pautaId"));
  const observacion = String(fd.get("observacion") ?? "").trim().slice(0, 1000);
  const r = await conPrestador(ctx.prestador.id, async (tx) => {
    const p = await tx.practica.findUnique({ where: { id: practicaId }, include: { alumno: { include: { institucion: true } } } });
    if (!p || !puedeVerPractica(ctx, p)) return { error: "No se encontró la práctica." };
    if (!["HABILITADO", "EN_PRACTICA", "EVALUADO"].includes(p.estado)) return { error: "La práctica aún no está habilitada." };
    const pauta = await tx.pautaSupervision.findUnique({ where: { id: pautaId } });
    if (!pauta) return { error: "Elige una pauta." };
    const items = pauta.items as string[];
    const resp = items.map((_, i) => String(fd.get(`i${i}`) ?? ""));
    if (resp.some((x) => !["cumple", "no_cumple", "no_aplica"].includes(x))) return { error: "Responde todos los ítems." };
    const aplican = resp.filter((x) => x !== "no_aplica");
    const logro = aplican.length ? Math.round((aplican.filter((x) => x === "cumple").length / aplican.length) * 100) : 100;
    const servicios = await tx.servicio.findMany({ where: { id: { in: p.servicios } } });
    const ahora = new Date();
    const TXT = { cumple: "Cumple", no_cumple: "No cumple", no_aplica: "No aplica" } as Record<string, string>;
    const pdf = await crearPdf({
      titulo: `Evaluación: ${pauta.nombre} (v${pauta.version})`,
      prestador: ctx.prestador.nombre,
      firma: `Firmado por ${ctx.usuario.nombre} (${NOMBRE_ROL[ctx.rol]}) el ${fechaHora(ahora)}. Constancia del elemento medible 4, pauta DP 4.2.`,
      bloques: [
        { p: `Alumno: ${p.alumno.nombre} · RUT ${p.alumno.rut}\n${p.alumno.carrera} · ${p.alumno.nivel} · ${p.alumno.institucion.nombre}\nServicio: ${servicios.map((s) => s.nombre).join(", ")} · Práctica del ${fecha(p.inicio)} al ${fecha(p.termino)}` },
        { tabla: [["Ítem", "Resultado"], ...items.map((t, i) => [t, TXT[resp[i]]])], anchos: [75, 25] },
        { p: `Logro: ${logro} % de los ítems que aplican.${observacion ? `\nObservaciones: ${observacion}` : ""}` },
      ],
    });
    const clave = await guardarBytes(ctx.prestador.id, pdf, "pdf");
    const e = await tx.evaluacion.create({ data: { prestadorId: ctx.prestador.id, practicaId, pautaId, evaluadorId: ctx.usuario.id, rolEvaluador: ctx.rol, fecha: ahora, resultado: { items: items.map((t, i) => ({ item: t, resultado: resp[i] })), logro, observacion }, pdf: clave, cerrada: true } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "evaluacion", entidadId: e.id, accion: "cerrar", usuarioId: ctx.usuario.id, despues: { practicaId, pauta: pauta.nombre, logro } });
    return { ok: `Evaluación cerrada (logro ${logro} %). El PDF firmado quedó en la ficha del alumno.` };
  });
  revalidatePath("/supervision");
  return r;
}
