import { exigir } from "@/lib/auth";
import { auditar, conPrestador } from "@/lib/db";
import { periodoActual, rangoPeriodo } from "@/lib/dp42";
import { pdfDp42 } from "@/lib/reporteDp42";

/** PDF del reporte DP 4.2 para la visita de acreditación (Calidad y Dirección). */
export async function GET(req: Request) {
  const ctx = await exigir("acreditacion");
  const p = new URL(req.url).searchParams.get("periodo") ?? "";
  const periodo = rangoPeriodo(p) ? p : periodoActual();
  const pdf = await conPrestador(ctx.prestador.id, async (tx) => {
    const b = await pdfDp42(tx, { prestador: ctx.prestador.nombre, periodo, generadoPor: `${ctx.usuario.nombre} (${ctx.usuario.email})` });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "reporte_dp42", entidadId: ctx.prestador.id, accion: "exportar_pdf", usuarioId: ctx.usuario.id, despues: { periodo } });
    return b;
  });
  return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="DP42-${periodo}.pdf"`, "Cache-Control": "private, no-store" } });
}
