import { contexto } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { leerArchivo } from "@/lib/archivos";
import { puedeVerPractica } from "@/lib/practicas";

/** Descarga de documentos y convenios, con los mismos permisos que la ficha. */
export async function GET(_: Request, { params }: { params: Promise<{ tipo: string; id: string }> }) {
  const { tipo, id } = await params;
  const ctx = await contexto();
  const clave = await conPrestador(ctx.prestador.id, async (tx) => {
    if (tipo === "documento") {
      const d = await tx.documentoAlumno.findUnique({ where: { id }, include: { practica: { include: { alumno: true } } } });
      return d && puedeVerPractica(ctx, d.practica) ? d.archivo : null;
    }
    if (tipo === "convenio") {
      const c = await tx.convenio.findUnique({ where: { id } });
      const ok = c && (ctx.rol === "CALIDAD" || ctx.rol === "DIRECCION" || (ctx.rol === "INSTITUCION" && ctx.institucionId === c.institucionId));
      return ok ? c.pdfFirmado : null;
    }
    if (tipo === "asistencia") {
      // Fotos de marcaje: Calidad, el jefe del servicio y el propio alumno. La institución no ve fotos.
      const a = await tx.asistencia.findUnique({ where: { id }, include: { practica: { include: { alumno: true } } } });
      if (!a?.foto) return null;
      const ok = ctx.rol === "CALIDAD" || (ctx.rol === "JEFE_SERVICIO" && ctx.servicioId === a.servicioId) || (ctx.rol === "ALUMNO" && ctx.alumnoId === a.practica.alumnoId);
      return ok ? a.foto : null;
    }
    if (tipo === "evaluacion") {
      const e = await tx.evaluacion.findUnique({ where: { id }, include: { practica: { include: { alumno: true } } } });
      return e?.pdf && puedeVerPractica(ctx, e.practica) ? e.pdf : null;
    }
    if (tipo === "cierre") {
      const c = await tx.cierreAsistencia.findUnique({ where: { id } });
      const ok = c && (ctx.rol === "CALIDAD" || ctx.rol === "DIRECCION" || (ctx.rol === "INSTITUCION" && ctx.institucionId === c.institucionId));
      return ok ? c.pdf : null;
    }
    return null;
  }).catch(() => null);
  if (!clave) return new Response("No encontrado", { status: 404 });
  const { datos, tipo: mime } = await leerArchivo(ctx.prestador.id, clave);
  return new Response(new Uint8Array(datos), { headers: { "Content-Type": mime, "Content-Disposition": "inline", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
