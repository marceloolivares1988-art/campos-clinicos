import "server-only";
import type { Tx } from "./db";
import { diaChile, jornadas, rangoMes, totales } from "./asistencia";

/** Resumen de un mes por institución y por alumno: lo que se cierra para el pago del convenio. */
export async function resumenMes(tx: Tx, mes: string, institucionId?: string) {
  const marcas = (await tx.asistencia.findMany({
    where: { fechaHora: rangoMes(mes), ...(institucionId ? { practica: { alumno: { institucionId } } } : {}) },
    include: { practica: { include: { alumno: true } } },
  })).filter((m) => diaChile(m.fechaHora).startsWith(mes));
  const porInst = new Map<string, { alumnos: Map<string, { nombre: string; rut: string; carrera: string; marcas: typeof marcas }> }>();
  for (const m of marcas) {
    const a = m.practica.alumno;
    const i = porInst.get(a.institucionId) ?? { alumnos: new Map() };
    const x = i.alumnos.get(a.id) ?? { nombre: a.nombre, rut: a.rut, carrera: a.carrera, marcas: [] };
    x.marcas.push(m);
    i.alumnos.set(a.id, x);
    porInst.set(a.institucionId, i);
  }
  return new Map([...porInst].map(([id, i]) => {
    const alumnos = [...i.alumnos.values()].map((a) => ({ ...a, ...totales(jornadas(a.marcas)) })).sort((x, y) => x.nombre.localeCompare(y.nombre));
    return [id, {
      alumnos,
      dias: alumnos.reduce((s, a) => s + a.dias, 0),
      horas: Math.round(alumnos.reduce((s, a) => s + a.horas, 0) * 10) / 10,
      pendientes: alumnos.reduce((s, a) => s + a.pendientes, 0),
      conAsistencia: alumnos.filter((a) => a.dias > 0).length,
    }];
  }));
}

export const nombreMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  const t = new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString("es-CL", { month: "long", year: "numeric", timeZone: "UTC" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
