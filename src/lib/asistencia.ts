import "server-only";
import type { Asistencia } from "@prisma/client";

const TZ = "America/Santiago";

/** Día calendario en Chile (AAAA-MM-DD) de una fecha. */
export const diaChile = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
export const horaChile = (d: Date) => d.toLocaleTimeString("es-CL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });
export const mesActual = () => diaChile(new Date()).slice(0, 7);

/** Rango UTC que cubre un mes de Chile (con margen; luego se filtra por día chileno). */
export function rangoMes(mes: string) {
  const [a, m] = mes.split("-").map(Number);
  return { gte: new Date(Date.UTC(a, m - 1, 1) - 86_400_000), lt: new Date(Date.UTC(a, m, 1) + 86_400_000) };
}
export function rangoDia(dia: string) {
  const d = new Date(`${dia}T00:00:00Z`);
  return { gte: new Date(d.getTime() - 6 * 3600_000), lt: new Date(d.getTime() + 30 * 3600_000) };
}

export type Jornada = { practicaId: string; servicioId: string; dia: string; entrada?: Asistencia; salida?: Asistencia };

/** Agrupa marcas en jornadas (una por práctica, servicio y día): primera entrada y última salida. */
export function jornadas(marcas: Asistencia[]): Jornada[] {
  const m = new Map<string, Jornada>();
  for (const a of [...marcas].sort((x, y) => +x.fechaHora - +y.fechaHora)) {
    const dia = diaChile(a.fechaHora);
    const k = `${a.practicaId}|${a.servicioId}|${dia}`;
    const j = m.get(k) ?? { practicaId: a.practicaId, servicioId: a.servicioId, dia };
    if (a.tipo === "ENTRADA" && !j.entrada) j.entrada = a;
    if (a.tipo === "SALIDA") j.salida = a;
    m.set(k, j);
  }
  return [...m.values()].sort((a, b) => b.dia.localeCompare(a.dia));
}

/** Días y horas validados (elemento medible 3 y base del pago). Una jornada cuenta si su entrada está validada; las horas, si también la salida. */
export function totales(js: Jornada[]) {
  let dias = 0, horas = 0, pendientes = 0;
  for (const j of js) {
    if ([j.entrada, j.salida].some((x) => x?.estado === "PENDIENTE")) pendientes++;
    if (j.entrada?.estado !== "VALIDADO") continue;
    dias++;
    if (j.salida?.estado === "VALIDADO") horas += Math.max(0, (+j.salida.fechaHora - +j.entrada.fechaHora) / 3600_000);
  }
  return { dias, horas: Math.round(horas * 10) / 10, pendientes };
}
