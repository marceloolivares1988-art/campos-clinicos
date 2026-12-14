"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contexto } from "@/lib/auth";
import { auditar, conPrestador } from "@/lib/db";
import { guardarArchivo, validarArchivo } from "@/lib/archivos";
import { puedeRevisar, puedeVerPractica, recalcularEstado, requisitosDe } from "@/lib/practicas";
import type { Resultado } from "@/components/FormAccion";

const rutas = () => { revalidatePath("/alumnos", "layout"); revalidatePath("/portal-alumnos", "layout"); revalidatePath("/mi-ficha"); };

/** Flujo A, paso 3: la institución sube (o corrige) un documento. Nunca se borra: se crea una nueva versión. */
export async function subirDocumento(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await contexto();
  if (ctx.rol !== "INSTITUCION" && ctx.rol !== "CALIDAD") return { error: "No tienes permiso para subir documentos." };
  const practicaId = String(fd.get("practicaId"));
  const requisitoId = String(fd.get("requisitoId"));
  const f = fd.get("archivo") as File | null;
  const err = validarArchivo(f);
  if (err) return { error: err };

  const r = await conPrestador(ctx.prestador.id, async (tx) => {
    const p = await tx.practica.findUnique({ where: { id: practicaId }, include: { alumno: true } });
    if (!p || !puedeVerPractica(ctx, p)) return "No se encontró la práctica.";
    if (!["INSCRITO", "DOCUMENTACION_PENDIENTE", "EN_REVISION", "HABILITADO"].includes(p.estado)) return "Esta práctica ya no recibe documentos.";
    const req = (await requisitosDe(tx, p.servicios)).find((x) => x.id === requisitoId);
    if (!req) return "Ese requisito no aplica a esta práctica.";
    const previo = await tx.documentoAlumno.findFirst({ where: { practicaId, requisitoId, vigente: true } });
    if (previo?.estado === "APROBADO") return "Ese documento ya está aprobado.";
    if (previo?.estado === "PENDIENTE") return "Ese documento ya está subido y esperando revisión.";
    const archivo = await guardarArchivo(ctx.prestador.id, f!);
    if (previo) await tx.documentoAlumno.update({ where: { id: previo.id }, data: { vigente: false } });
    const doc = await tx.documentoAlumno.create({ data: { prestadorId: ctx.prestador.id, practicaId, requisitoId, archivo, version: (previo?.version ?? 0) + 1 } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "documento", entidadId: doc.id, accion: previo ? "corregir" : "subir", usuarioId: ctx.usuario.id, despues: { practicaId, requisito: req.nombre, version: doc.version } });
    await recalcularEstado(tx, ctx.prestador.id, practicaId, ctx.usuario.id);
    return null;
  });
  if (r) return { error: r };
  rutas();
  return { ok: "Documento subido." };
}

const Revision = z.object({
  documentoId: z.string().uuid(),
  decision: z.enum(["aprobar", "rechazar"]),
  observacion: z.string().trim().max(500).optional(),
});

/** Flujo A, paso 5: el servicio de destino (o Calidad) aprueba o rechaza cada documento. */
export async function revisarDocumento(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await contexto();
  const d = Revision.safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: "Datos incompletos." };
  if (d.data.decision === "rechazar" && !d.data.observacion) return { error: "Para rechazar, escribe qué hay que corregir." };
  const r = await conPrestador(ctx.prestador.id, async (tx) => {
    const doc = await tx.documentoAlumno.findUnique({ where: { id: d.data.documentoId }, include: { practica: true, requisito: true } });
    if (!doc || !doc.vigente) return "El documento ya no está vigente.";
    if (!puedeRevisar(ctx, doc.practica.servicios)) return "No te corresponde revisar este documento.";
    if (doc.estado !== "PENDIENTE") return "Este documento ya fue revisado.";
    const estado = d.data.decision === "aprobar" ? "APROBADO" : "RECHAZADO";
    await tx.documentoAlumno.update({ where: { id: doc.id }, data: { estado, observacion: d.data.observacion || null, revisorId: ctx.usuario.id, revisadoEn: new Date() } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "documento", entidadId: doc.id, accion: estado === "APROBADO" ? "aprobar" : "rechazar", usuarioId: ctx.usuario.id, despues: { requisito: doc.requisito.nombre, observacion: d.data.observacion } });
    await recalcularEstado(tx, ctx.prestador.id, doc.practicaId, ctx.usuario.id);
    return null;
  });
  if (r) return { error: r };
  rutas();
  return { ok: d.data.decision === "aprobar" ? "Documento aprobado." : "Documento rechazado. La institución verá tu observación." };
}
