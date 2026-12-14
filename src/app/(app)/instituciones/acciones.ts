"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { auditar, conPrestador } from "@/lib/db";
import { desdeInput, normalizarRut } from "@/lib/formato";
import { guardarArchivo, validarArchivo } from "@/lib/archivos";
import { darAcceso, textoClave } from "@/lib/usuarios";
import type { Resultado } from "@/components/FormAccion";

const fechaTxt = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Completa las fechas del convenio.");
const Convenio = z.object({
  inicio: fechaTxt,
  termino: fechaTxt,
  unidadCobro: z.enum(["", "día", "hora", "alumno-mes"]).optional(),
  valor: z.string().optional(),
}).refine((c) => c.termino >= c.inicio, "El término del convenio no puede ser antes del inicio.");

const Institucion = z.object({
  nombre: z.string().trim().min(3, "Escribe el nombre de la institución."),
  rut: z.string().trim().optional(),
  tipo: z.enum(["Universidad", "Instituto profesional", "Centro de formación técnica"]),
  carreras: z.array(z.string()).min(1, "Marca al menos una carrera."),
  coordNombre: z.string().trim().min(3, "Escribe el nombre del coordinador."),
  coordEmail: z.string().trim().toLowerCase().email("El correo del coordinador no es válido."),
});

async function pdfConvenio(prestadorId: string, fd: FormData) {
  const f = fd.get("pdf") as File | null;
  if (!f || f.size === 0) return { clave: undefined };
  const err = validarArchivo(f);
  if (err) return { error: err };
  return { clave: await guardarArchivo(prestadorId, f) };
}

/** Flujo A, paso previo: Calidad crea la institución, su convenio y su responsable. */
export async function crearInstitucion(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("instituciones");
  const d = Institucion.safeParse({ ...Object.fromEntries(fd), carreras: fd.getAll("carreras") });
  if (!d.success) return { error: d.error.issues[0].message };
  const c = Convenio.safeParse(Object.fromEntries(fd));
  if (!c.success) return { error: c.error.issues[0].message };
  let rut: string | undefined;
  if (d.data.rut) { const r = normalizarRut(d.data.rut); if (!r) return { error: "El RUT de la institución no es válido." }; rut = r; }
  const pdf = await pdfConvenio(ctx.prestador.id, fd);
  if (pdf.error) return { error: pdf.error };

  const ins = await conPrestador(ctx.prestador.id, async (tx) => {
    if (await tx.institucionEducacional.findFirst({ where: { nombre: d.data.nombre } })) return null;
    const ins = await tx.institucionEducacional.create({ data: { prestadorId: ctx.prestador.id, nombre: d.data.nombre, rut, tipo: d.data.tipo, carreras: d.data.carreras, contacto: d.data.coordEmail } });
    const conv = await tx.convenio.create({ data: { prestadorId: ctx.prestador.id, institucionId: ins.id, inicio: desdeInput(c.data.inicio), termino: desdeInput(c.data.termino), unidadCobro: c.data.unidadCobro || null, valor: c.data.valor ? Number(c.data.valor) : null, pdfFirmado: pdf.clave } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "institucion", entidadId: ins.id, accion: "crear", usuarioId: ctx.usuario.id, despues: { ...d.data, convenio: conv.id } });
    return ins;
  });
  if (!ins) return { error: "Ya existe una institución con ese nombre en este prestador." };
  const acc = await darAcceso({ email: d.data.coordEmail, nombre: d.data.coordNombre, prestadorId: ctx.prestador.id, rol: "INSTITUCION", extra: { institucionId: ins.id } });
  revalidatePath("/instituciones");
  return { ok: `${ins.nombre} quedó creada con su convenio.${textoClave(d.data.coordEmail, acc.clave)}` };
}

export async function agregarConvenio(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("instituciones");
  const c = Convenio.safeParse(Object.fromEntries(fd));
  if (!c.success) return { error: c.error.issues[0].message };
  const institucionId = String(fd.get("institucionId"));
  const pdf = await pdfConvenio(ctx.prestador.id, fd);
  if (pdf.error) return { error: pdf.error };
  const ok = await conPrestador(ctx.prestador.id, async (tx) => {
    const ins = await tx.institucionEducacional.findUnique({ where: { id: institucionId } });
    if (!ins) return false;
    const conv = await tx.convenio.create({ data: { prestadorId: ctx.prestador.id, institucionId, inicio: desdeInput(c.data.inicio), termino: desdeInput(c.data.termino), unidadCobro: c.data.unidadCobro || null, valor: c.data.valor ? Number(c.data.valor) : null, pdfFirmado: pdf.clave } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "convenio", entidadId: conv.id, accion: "crear", usuarioId: ctx.usuario.id, despues: c.data });
    return true;
  });
  if (!ok) return { error: "No se encontró la institución." };
  revalidatePath(`/instituciones/${institucionId}`);
  return { ok: "Convenio agregado." };
}

const Coord = z.object({ nombre: z.string().trim().min(3, "Escribe el nombre."), email: z.string().trim().toLowerCase().email("El correo no es válido.") });

export async function agregarCoordinador(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("instituciones");
  const d = Coord.safeParse(Object.fromEntries(fd));
  if (!d.success) return { error: d.error.issues[0].message };
  const institucionId = String(fd.get("institucionId"));
  const existe = await conPrestador(ctx.prestador.id, (tx) => tx.institucionEducacional.findUnique({ where: { id: institucionId } }));
  if (!existe) return { error: "No se encontró la institución." };
  const acc = await darAcceso({ email: d.data.email, nombre: d.data.nombre, prestadorId: ctx.prestador.id, rol: "INSTITUCION", extra: { institucionId } });
  await conPrestador(ctx.prestador.id, (tx) => auditar(tx, { prestadorId: ctx.prestador.id, entidad: "institucion", entidadId: institucionId, accion: "acceso_portal", usuarioId: ctx.usuario.id, despues: { email: d.data.email } }));
  revalidatePath(`/instituciones/${institucionId}`);
  return { ok: `Acceso al portal creado.${textoClave(d.data.email, acc.clave)}` };
}

export async function irAInstitucion(fd: FormData) {
  redirect(`/instituciones/${String(fd.get("id"))}`);
}
