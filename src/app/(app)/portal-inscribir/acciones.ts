"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auditar, conPrestador } from "@/lib/db";
import { desdeInput, normalizarRut } from "@/lib/formato";
import { ocupacionCupos } from "@/lib/practicas";
import { portal } from "@/lib/portal";
import { darAcceso, textoClave } from "@/lib/usuarios";
import { avisarSinActividades } from "@/lib/alertas";
import type { Resultado } from "@/components/FormAccion";

const fechaTxt = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Completa las fechas de la práctica.");
const Datos = z.object({
  rut: z.string().trim().min(3, "Escribe el RUT."),
  nombre: z.string().trim().min(5, "Escribe el nombre completo."),
  email: z.string().trim().toLowerCase().email("El correo del alumno no es válido.").or(z.literal("")),
  carrera: z.string().min(2, "Elige la carrera."),
  nivel: z.string().trim().min(2, "Escribe el nivel."),
  inicio: fechaTxt,
  termino: fechaTxt,
  cupos: z.array(z.string().uuid()).min(1, "Elige al menos un servicio de rotación."),
}).refine((d) => d.termino >= d.inicio, "El término no puede ser antes del inicio.");

/** Flujo A, paso 2: la institución inscribe al alumno y le asigna servicios con cupo libre. */
export async function inscribirAlumno(_: Resultado, fd: FormData): Promise<Resultado> {
  const { ctx, ins, conv } = await portal("portal-inscribir");
  if (!conv.vigente) return { error: "Sin convenio vigente no se pueden inscribir alumnos." };
  const d = Datos.safeParse({ ...Object.fromEntries(fd), cupos: fd.getAll("cupos") });
  if (!d.success) return { error: d.error.issues[0].message };
  const rut = normalizarRut(d.data.rut);
  if (!rut) return { error: "El RUT no es válido. Revisa el dígito verificador." };
  if (!ins.carreras.includes(d.data.carrera)) return { error: "Esa carrera no está en el convenio." };

  const r = await conPrestador(ctx.prestador.id, async (tx) => {
    // Bloqueo para que dos inscripciones simultáneas no tomen el último cupo.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${ctx.prestador.id}))`;
    if (await tx.alumno.findFirst({ where: { rut } })) return { error: "Ese RUT ya está inscrito en este prestador." };
    const cupos = (await ocupacionCupos(tx)).filter((c) => d.data.cupos.includes(c.id));
    if (cupos.length !== d.data.cupos.length) return { error: "Uno de los servicios elegidos ya no existe." };
    for (const c of cupos) {
      if (!c.instituciones.some((i) => i.institucionId === ins.id)) return { error: `No tienes acceso al cupo de ${c.servicio.nombre}.` };
      if (c.carrera !== d.data.carrera) return { error: `El cupo de ${c.servicio.nombre} es para ${c.carrera}, no para ${d.data.carrera}.` };
      if (c.libres <= 0) return { error: `${c.servicio.nombre} ya no tiene cupo libre para ${c.carrera}.` };
    }
    const a = await tx.alumno.create({ data: { prestadorId: ctx.prestador.id, institucionId: ins.id, rut, nombre: d.data.nombre, email: d.data.email || null, carrera: d.data.carrera, nivel: d.data.nivel } });
    const p = await tx.practica.create({ data: { prestadorId: ctx.prestador.id, alumnoId: a.id, servicios: [...new Set(cupos.map((c) => c.servicioId))], inicio: desdeInput(d.data.inicio), termino: desdeInput(d.data.termino), estado: "DOCUMENTACION_PENDIENTE" } });
    await tx.practicaCupo.createMany({ data: cupos.map((c) => ({ practicaId: p.id, cupoId: c.id, prestadorId: ctx.prestador.id })) });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "alumno", entidadId: a.id, accion: "inscribir", usuarioId: ctx.usuario.id, despues: { ...d.data, rut, practica: p.id } });
    return { a };
  });
  if ("error" in r) return { error: r.error };
  // Alerta DP 4.2 (EM 1 y 2) si esa carrera y nivel aún no tiene listado de actividades.
  await avisarSinActividades(ctx.prestador, d.data.carrera, d.data.nivel).catch((e) => console.error("alerta em12", e));
  let msg = `${r.a.nombre} quedó inscrito. Ahora sube sus documentos desde su ficha.`;
  if (d.data.email) {
    const acc = await darAcceso({ email: d.data.email, nombre: d.data.nombre, prestadorId: ctx.prestador.id, rol: "ALUMNO", extra: { alumnoId: r.a.id } });
    msg += textoClave(d.data.email, acc.clave);
  }
  revalidatePath("/portal-alumnos");
  return { ok: msg };
}
