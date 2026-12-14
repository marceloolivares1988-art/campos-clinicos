import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { Cabecera } from "@/components/Cabecera";
import { EJEMPLOS, type Config } from "@/components/graficos/datos";
import { datosPresentacion, datosTablero } from "@/lib/tablero";
import { Tablero } from "./Tablero";

export default async function Dashboards() {
  const ctx = await exigir("dashboards");
  const d = await conPrestador(ctx.prestador.id, async (tx) => {
    let panel = await tx.panelGrafico.findMany({ where: { usuarioId: ctx.usuario.id }, orderBy: { orden: "asc" } });
    if (!panel.length && !(await tx.eventoAuditoria.findFirst({ where: { entidad: "panel", usuarioId: ctx.usuario.id } }))) {
      // Primera visita: el panel parte con cuatro ejemplos.
      await tx.panelGrafico.createMany({ data: EJEMPLOS.slice(0, 4).map((config, orden) => ({ prestadorId: ctx.prestador.id, usuarioId: ctx.usuario.id, orden, config })) });
      await tx.eventoAuditoria.create({ data: { prestadorId: ctx.prestador.id, entidad: "panel", entidadId: ctx.usuario.id, accion: "crear", usuarioId: ctx.usuario.id } });
      panel = await tx.panelGrafico.findMany({ where: { usuarioId: ctx.usuario.id }, orderBy: { orden: "asc" } });
    }
    const { rep, ...datos } = await datosTablero(tx);
    return { panel: panel.map((p) => ({ id: p.id, c: p.config as Config })), datos, pres: await datosPresentacion(tx, rep) };
  }, 30_000);
  return (
    <>
      <Cabecera icono="chart" titulo="Dashboards" bajada={`Arma tus gráficos arrastrando campos o partiendo de un ejemplo. Los números se calculan solos con los datos de ${ctx.prestador.nombre}.`} />
      <Tablero prestador={ctx.prestador.nombre} panel={d.panel} datos={d.datos} pres={d.pres} />
    </>
  );
}
