import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { procesarCola, recordarAsistencia, revisarAlertas } from "@/lib/alertas";

/**
 * Tarea programada: se llama cada 10 a 15 minutos con
 *   Authorization: Bearer $CRON_SECRET
 * Revisa las alertas DP 4.2 de cada prestador (cada regla decide si toca según su "Cuándo"),
 * agenda el recordatorio de asistencia de las 20:00 y envía la cola de correos de los flujos.
 */
export const dynamic = "force-dynamic";

function autorizado(req: Request) {
  const s = process.env.CRON_SECRET;
  if (!s || s.length < 16) return false;
  const a = Buffer.from(req.headers.get("authorization") ?? ""), b = Buffer.from(`Bearer ${s}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function correr(req: Request) {
  if (!autorizado(req)) return Response.json({ error: "No autorizado" }, { status: 401 });
  const prestadores = await prisma.prestador.findMany({ where: { estado: { not: "SUSPENDIDO" } } });
  const resultado = [];
  for (const p of prestadores) {
    const r = { prestador: p.slug, alertas: 0, recordatorios: 0, correos: 0, error: undefined as string | undefined };
    try {
      r.alertas = await revisarAlertas(p);
      r.recordatorios = await recordarAsistencia(p);
      r.correos = await procesarCola(p);
    } catch (e) {
      r.error = e instanceof Error ? e.message : "error";
    }
    resultado.push(r);
  }
  return Response.json({ ok: true, resultado });
}

export const GET = correr;
export const POST = correr;
