"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { auditar, conPrestador } from "@/lib/db";
import type { Resultado } from "@/components/FormAccion";

const Datos = z.object({ ids: z.array(z.string().uuid()).min(1, "Marca al menos una asistencia."), decision: z.enum(["validar", "rechazar"]), motivo: z.string().trim().max(300).optional() });

/** Flujo B, paso 3: el jefe de servicio (o Calidad) valida o rechaza las marcas. */
export async function validarAsistencias(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("asistencia");
  if (ctx.rol !== "JEFE_SERVICIO" && ctx.rol !== "CALIDAD") return { error: "No tienes permiso para validar asistencia." };
  const d = Datos.safeParse({ ids: fd.getAll("ids"), decision: fd.get("decision"), motivo: fd.get("motivo") || undefined });
  if (!d.success) return { error: d.error.issues[0].message };
  if (d.data.decision === "rechazar" && !d.data.motivo) return { error: "Para rechazar, escribe el motivo." };
  const n = await conPrestador(ctx.prestador.id, async (tx) => {
    const marcas = await tx.asistencia.findMany({ where: { id: { in: d.data.ids }, estado: "PENDIENTE", ...(ctx.rol === "JEFE_SERVICIO" ? { servicioId: ctx.servicioId ?? "-" } : {}) } });
    // Un mes ya cerrado para pago no se modifica.
    for (const m of marcas) {
      const a = await tx.practica.findUniqueOrThrow({ where: { id: m.practicaId }, select: { alumno: { select: { institucionId: true } } } });
      const mes = m.fechaHora.toLocaleDateString("en-CA", { timeZone: "America/Santiago" }).slice(0, 7);
      if (await tx.cierreAsistencia.findFirst({ where: { institucionId: a.alumno.institucionId, mes } })) throw new Error(`El mes ${mes} ya está cerrado`);
    }
    const estado = d.data.decision === "validar" ? "VALIDADO" : "RECHAZADO";
    await tx.asistencia.updateMany({ where: { id: { in: marcas.map((m) => m.id) } }, data: { estado, validadoPorId: ctx.usuario.id, validadoEn: new Date(), motivoRechazo: estado === "RECHAZADO" ? d.data.motivo : null } });
    for (const m of marcas) await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "asistencia", entidadId: m.id, accion: estado === "VALIDADO" ? "validar" : "rechazar", usuarioId: ctx.usuario.id, despues: { practicaId: m.practicaId, motivo: d.data.motivo } });
    return marcas.length;
  }).catch((e: Error) => e.message);
  if (typeof n === "string") return { error: `${n}: ya no se pueden cambiar sus marcas.` };
  revalidatePath("/asistencia");
  return { ok: `${n} marca${n === 1 ? "" : "s"} ${d.data.decision === "validar" ? "validada" : "rechazada"}${n === 1 ? "" : "s"}.` };
}

export async function renovarQr(fd: FormData) {
  const ctx = await exigir("cupos");
  const id = String(fd.get("id"));
  await conPrestador(ctx.prestador.id, async (tx) => {
    const codigoQr = crypto.randomUUID().replaceAll("-", "");
    await tx.servicio.update({ where: { id }, data: { codigoQr } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "servicio", entidadId: id, accion: "renovar_qr", usuarioId: ctx.usuario.id });
  });
  revalidatePath("/asistencia/qr");
}
