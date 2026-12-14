import "server-only";
import type { EstadoPractica } from "@prisma/client";
import type { Tx } from "./db";
import { diaChile, jornadas, mesActual, rangoMes, totales } from "./asistencia";
import { calcularDp42, periodoActual, type Reporte } from "./dp42";
import { ESTADO_PRACTICA, estadoConvenio } from "./formato";
import { ocupacionCupos } from "./practicas";
import { nombreMes, resumenMes } from "./pago";
import type { Datos, Hecho } from "@/components/graficos/datos";

export const ORDEN_ESTADOS: EstadoPractica[] = ["INSCRITO", "DOCUMENTACION_PENDIENTE", "EN_REVISION", "HABILITADO", "EN_PRACTICA", "EVALUADO", "RECHAZADO"];

const corto = (mes: string) => { const t = nombreMes(mes); return `${t.slice(0, 3)} ${mes.slice(2, 4)}`; };
function ultimosMeses(n: number) {
  const [a, m] = mesActual().split("-").map(Number);
  return Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(a, m - 1 - (n - 1 - i), 1)); return d.toISOString().slice(0, 7); });
}

/**
 * Tabla de hechos para los gráficos: una fila por práctica, servicio de rotación y mes
 * (últimos 6 meses), con días y horas validados y documentos pendientes.
 * El mes actual incluye a todos los alumnos (es la foto de hoy).
 */
export async function datosTablero(tx: Tx, rep?: Reporte): Promise<Datos & { rep: Reporte }> {
  const meses = ultimosMeses(6), hoy = meses[meses.length - 1];
  const desde = rangoMes(meses[0]).gte;
  const [practicas, servicios, reqs, marcas] = await Promise.all([
    tx.practica.findMany({ include: { alumno: { include: { institucion: { select: { nombre: true } } } }, documentos: { where: { vigente: true }, select: { requisitoId: true, estado: true } } } }),
    tx.servicio.findMany({ select: { id: true, nombre: true } }),
    tx.requisito.findMany(),
    tx.asistencia.findMany({ where: { fechaHora: { gte: desde } } }),
  ]);
  const nomServ = new Map(servicios.map((s) => [s.id, s.nombre]));
  const porClave = new Map<string, typeof marcas>();
  for (const m of marcas) {
    const k = `${m.practicaId}|${m.servicioId}|${diaChile(m.fechaHora).slice(0, 7)}`;
    porClave.set(k, [...(porClave.get(k) ?? []), m]);
  }
  const hechos: Hecho[] = [];
  for (const p of practicas) {
    const aplican = reqs.filter((r) => r.obligatorio && (r.serviciosIds.length === 0 || r.serviciosIds.some((s) => p.servicios.includes(s))));
    const pend = ["RECHAZADO", "EVALUADO"].includes(p.estado) ? 0 : aplican.filter((r) => p.documentos.find((d) => d.requisitoId === r.id)?.estado !== "APROBADO").length;
    const ini = diaChile(p.inicio).slice(0, 7), fin = diaChile(p.termino).slice(0, 7);
    for (const sid of p.servicios) for (const mes of meses) {
      const enMes = mes === hoy || (ini <= mes && fin >= mes && ini <= hoy);
      if (!enMes) continue;
      const t = totales(jornadas(porClave.get(`${p.id}|${sid}|${mes}`) ?? []));
      hechos.push({ pid: p.id, servicio: nomServ.get(sid) ?? "—", carrera: p.alumno.carrera, inst: p.alumno.institucion.nombre, estado: ESTADO_PRACTICA[p.estado][0], mes: corto(mes), dias: t.dias, horas: t.horas, pend: mes === hoy ? pend : 0 });
    }
  }
  const r = rep ?? (await calcularDp42(tx, periodoActual()));
  return { hechos, meses: meses.map(corto), puntos: r.puntos.filter((x) => x.estado !== "No aplica").map((x) => ({ nombre: x.nombre, pc: x.pc, estado: x.estado, em: x.em.map((e) => e.ok) })), rep: r };
}

/** Todo lo que necesitan las 9 láminas de "Hacer presentación". */
export async function datosPresentacion(tx: Tx, rep: Reporte) {
  const hoy = new Date();
  const [insts, porEstado, cupos, pendAsis, evalVencidas] = await Promise.all([
    tx.institucionEducacional.findMany({ include: { convenios: { orderBy: { termino: "desc" }, take: 1 }, cupos: { include: { cupo: true } }, alumnos: { include: { practicas: { select: { estado: true } } } } }, orderBy: { nombre: "asc" } }),
    tx.practica.groupBy({ by: ["estado"], _count: true }),
    ocupacionCupos(tx),
    tx.asistencia.count({ where: { estado: "PENDIENTE" } }),
    Promise.resolve(rep.puntos.reduce((a, p) => a + p.vencimientos.filter((v) => v.vencida).length, 0)),
  ]);
  const activos: EstadoPractica[] = ["INSCRITO", "DOCUMENTACION_PENDIENTE", "EN_REVISION", "HABILITADO", "EN_PRACTICA"];
  const instituciones = insts.map((i) => {
    const conv = estadoConvenio(i.convenios[0], hoy);
    return {
      nombre: i.nombre, tipo: i.tipo, carreras: i.carreras.join(", "), convenio: conv.texto, vigente: conv.vigente,
      alumnos: i.alumnos.filter((a) => a.practicas.some((p) => activos.includes(p.estado))).length,
      cupos: i.cupos.reduce((s, c) => s + c.cupo.cantidad * c.cupo.alumnosPorCupo, 0),
    };
  });
  const est = ORDEN_ESTADOS.map((e) => porEstado.find((x) => x.estado === e)?._count ?? 0);

  // Pago: el último mes terminado.
  const [a, m] = mesActual().split("-").map(Number);
  const mesPago = new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 7);
  const res = await resumenMes(tx, mesPago);
  const cierres = await tx.cierreAsistencia.findMany({ where: { mes: mesPago } });
  const pago = insts.filter((i) => res.has(i.id)).map((i) => {
    const r = res.get(i.id)!, c = cierres.find((x) => x.institucionId === i.id);
    const estado = c?.conformidadEn ? "Listo para pago" : c ? "Esperando conformidad" : r.pendientes ? "Con pendientes de validar" : "Por cerrar";
    return { nombre: i.nombre, alumnos: r.conAsistencia, dias: r.dias, horas: r.horas, pendientes: r.pendientes, conformidad: c?.conformidadEn ? `Dada el ${c.conformidadEn.toLocaleDateString("es-CL", { timeZone: "America/Santiago" })}` : c ? "Pendiente" : "—", estado };
  });

  const pendientes = [
    ...rep.puntos.filter((p) => p.estado === "No cumple").map((p) => `DP 4.2: ${p.nombre} está en ${p.pc} % (bajo el 75 %)`),
    ...rep.sinActividades.map((g) => `Falta el listado de actividades de ${g.carrera} · ${g.nivel}`),
    ...instituciones.filter((i) => !i.vigente || /vence/i.test(i.convenio)).map((i) => `Convenio con ${i.nombre}: ${i.convenio.toLowerCase()}`),
    ...(est[1] ? [`${est[1]} alumno${est[1] === 1 ? "" : "s"} con documentación pendiente`] : []),
    ...(est[2] ? [`${est[2]} alumno${est[2] === 1 ? "" : "s"} con documentos por revisar`] : []),
    ...(pendAsis ? [`${pendAsis} marcas de asistencia por validar`] : []),
    ...(evalVencidas ? [`${evalVencidas} evaluaci${evalVencidas === 1 ? "ón periódica vencida" : "ones periódicas vencidas"}`] : []),
    ...pago.filter((p) => p.estado !== "Listo para pago").map((p) => `Pago de ${nombreMes(mesPago).toLowerCase()} a ${p.nombre}: ${p.estado.toLowerCase()}`),
    ...cupos.filter((c) => c.libres === 0).map((c) => `Cupos completos en ${c.servicio.nombre} (${c.carrera})`),
  ];

  return {
    instituciones, est,
    cupos: cupos.map((c) => ({ servicio: c.servicio.nombre, punto: c.servicio.esPuntoVerificacion, carrera: c.carrera, nivel: c.nivel, instituciones: c.instituciones.map((i) => i.institucion.nombre).join(", "), usados: c.usados, capacidad: c.capacidad })),
    dp: { global: rep.global, puntos: rep.puntos.map((p) => ({ nombre: p.nombre, em: p.em.map((e) => e.ok), pc: p.pc, estado: p.estado })) },
    pago, mesPago: nombreMes(mesPago), pendientes,
  };
}
export type DatosPresentacion = Awaited<ReturnType<typeof datosPresentacion>>;
