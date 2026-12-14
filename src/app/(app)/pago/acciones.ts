"use server";
import { revalidatePath } from "next/cache";
import { exigir } from "@/lib/auth";
import { auditar, conPrestador } from "@/lib/db";
import { guardarBytes } from "@/lib/archivos";
import { fechaHora } from "@/lib/formato";
import { crearPdf } from "@/lib/pdf";
import { nombreMes, resumenMes } from "@/lib/pago";
import { mesActual } from "@/lib/asistencia";
import type { Resultado } from "@/components/FormAccion";

/** Flujo B, paso 6: Calidad cierra el mes por institución y se genera la lista firmada en PDF. */
export async function cerrarMes(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("pago");
  const institucionId = String(fd.get("institucionId"));
  const mes = String(fd.get("mes"));
  if (!/^\d{4}-\d{2}$/.test(mes)) return { error: "Mes inválido." };
  if (mes >= mesActual()) return { error: "Un mes se cierra cuando termina." };
  const r = await conPrestador(ctx.prestador.id, async (tx) => {
    const ins = await tx.institucionEducacional.findUnique({ where: { id: institucionId } });
    if (!ins) return { error: "No se encontró la institución." };
    if (await tx.cierreAsistencia.findFirst({ where: { institucionId, mes } })) return { error: "Ese mes ya está cerrado." };
    const res = (await resumenMes(tx, mes, institucionId)).get(institucionId);
    if (!res || res.dias === 0) return { error: "No hay asistencia validada ese mes." };
    if (res.pendientes > 0) return { error: `Quedan ${res.pendientes} jornadas sin validar. Valídalas antes de cerrar.` };
    const ahora = new Date();
    const pdf = await crearPdf({
      titulo: `Asistencia validada · ${nombreMes(mes)}\n${ins.nombre}`,
      prestador: ctx.prestador.nombre,
      firma: `Cerrado por ${ctx.usuario.nombre} (${ctx.usuario.email}) el ${fechaHora(ahora)}. Documento generado por el sistema de Campos Clínicos.`,
      bloques: [
        { p: `Lista de alumnos con su asistencia validada por el jefe de servicio. ${res.conAsistencia} alumnos, ${res.dias} días y ${res.horas.toLocaleString("es-CL")} horas validadas. Medio verificador para el pago del convenio.` },
        { tabla: [["Alumno", "RUT", "Carrera", "Días", "Horas"], ...res.alumnos.map((a) => [a.nombre, a.rut, a.carrera, String(a.dias), a.horas.toLocaleString("es-CL")]), ["Total", "", "", String(res.dias), res.horas.toLocaleString("es-CL")]], anchos: [34, 18, 22, 10, 10] },
      ],
    });
    const clave = await guardarBytes(ctx.prestador.id, pdf, "pdf");
    const c = await tx.cierreAsistencia.create({ data: { prestadorId: ctx.prestador.id, institucionId, mes, alumnos: res.conAsistencia, diasValidados: res.dias, horasValidadas: res.horas, pdf: clave, cerradoPorId: ctx.usuario.id, cerradoEn: ahora } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "cierre", entidadId: c.id, accion: "cerrar", usuarioId: ctx.usuario.id, despues: { mes, institucion: ins.nombre, dias: res.dias, horas: res.horas } });
    await tx.notificacion.create({ data: { prestadorId: ctx.prestador.id, destinatario: `institucion:${institucionId}`, canal: "correo", evento: `Asistencia de ${nombreMes(mes)} cerrada: falta tu conformidad`, enlace: "/portal-asistencia" } });
    return { ok: `${nombreMes(mes)} cerrado para ${ins.nombre}. La universidad ya puede dar su conformidad.` };
  });
  revalidatePath("/pago");
  return r;
}

/** La universidad revisa la lista en su portal y da su conformidad; con eso se emite el pago. */
export async function darConformidad(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("portal-asistencia");
  const id = String(fd.get("id"));
  const r = await conPrestador(ctx.prestador.id, async (tx) => {
    const c = await tx.cierreAsistencia.findUnique({ where: { id } });
    if (!c || c.institucionId !== ctx.institucionId) return { error: "No se encontró el cierre." };
    if (c.conformidadEn) return { error: "Ya diste tu conformidad." };
    await tx.cierreAsistencia.update({ where: { id }, data: { conformidadPorId: ctx.usuario.id, conformidadEn: new Date() } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "cierre", entidadId: id, accion: "conformidad", usuarioId: ctx.usuario.id, despues: { mes: c.mes } });
    return { ok: `Conformidad registrada para ${nombreMes(c.mes)}.` };
  });
  revalidatePath("/portal-asistencia");
  return r;
}
