import { prisma } from "@/lib/db";

/** Para el monitoreo y el healthcheck de Docker: responde 200 si la base contesta. */
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
