import "server-only";
import { exigir } from "./auth";
import { conPrestador } from "./db";
import { estadoConvenio } from "./formato";
import type { Modulo } from "./permisos";

/** Contexto del portal: la institución del coordinador y si su convenio está vigente. */
export async function portal(m: Modulo) {
  const ctx = await exigir(m);
  const ins = await conPrestador(ctx.prestador.id, (tx) =>
    tx.institucionEducacional.findUnique({ where: { id: ctx.institucionId ?? "00000000-0000-0000-0000-000000000000" }, include: { convenios: { orderBy: { termino: "desc" }, take: 1 } } }),
  );
  if (!ins) throw new Error("Membresía de institución sin institución asociada");
  const conv = estadoConvenio(ins.convenios[0]);
  return { ctx, ins, conv };
}
