import "server-only";
import type { EstadoPractica } from "@prisma/client";
import type { Tx } from "./db";
import { diaChile } from "./asistencia";

/**
 * Cumplimiento de la característica DP 4.2 por punto de verificación.
 *
 * Elementos medibles (EM) y cómo se miden con los datos del sistema:
 * - EM 1: cada carrera y nivel que rota en el punto tiene su listado de actividades permitidas.
 * - EM 2: esas actividades tienen definido su nivel de supervisión.
 * - EM 3: hay una pauta (programa) de supervisión para el punto y la asistencia se valida a tiempo (90 % o más).
 * - EM 4: cada alumno en práctica tiene su evaluación periódica al día (una cada 30 días).
 * El punto "Dirección o gerencia" mide solo los EM 1 y 2, para todo el prestador.
 * Un punto sin alumnos en el período queda "No aplica" y no cuenta para el global.
 */

export const UMBRAL = 75;
export const PERIODO_EVAL_DIAS = 30;
export const META_ASISTENCIA = 90;
export const SIN_DEFINIR = "Por definir";
export const NIVELES_SUPERVISION = ["Directa: el tutor está presente", "Indirecta: el tutor está disponible en el servicio", "Solo observa", SIN_DEFINIR];
export const NOMBRE_EM = ["EM 1 · Actividades por carrera y nivel", "EM 2 · Nivel de supervisión", "EM 3 · Programa de supervisión", "EM 4 · Evaluación periódica"];
export const CORTO_EM = ["EM 1", "EM 2", "EM 3", "EM 4"];

const ROTANDO: EstadoPractica[] = ["HABILITADO", "EN_PRACTICA", "EVALUADO"];
const DIA = 86_400_000;

export type Elemento = { ok: boolean | null; detalle: string };
export type EstadoPunto = "Cumple" | "En riesgo" | "No cumple" | "No aplica";
export type Vencimiento = { practicaId: string; alumno: string; fecha: string; vencida: boolean; pauta: string };
export type Punto = {
  id: string; nombre: string; esDireccion: boolean; alumnos: number;
  em: Elemento[]; aplicables: number; cumplen: number; pc: number;
  estado: EstadoPunto; falta: string[]; asistenciaPc: number | null; vencimientos: Vencimiento[];
};
export type Reporte = {
  periodo: string; desde: Date; hasta: Date; corte: Date;
  puntos: Punto[];
  global: { pc: number; cumplen: number; aplicables: number; cumple: boolean };
  sinActividades: { carrera: string; nivel: string; alumnos: number }[];
  sinNivel: { carrera: string; nivel: string; procedimiento: string }[];
};

/** Semestres: AAAA-1 (enero a junio) y AAAA-2 (julio a diciembre). */
export function rangoPeriodo(periodo: string) {
  const m = /^(\d{4})-([12])$/.exec(periodo);
  if (!m) return null;
  const a = Number(m[1]), s = Number(m[2]);
  return { desde: new Date(Date.UTC(a, s === 1 ? 0 : 6, 1)), hasta: new Date(Date.UTC(a, s === 1 ? 6 : 12, 1) - DIA) };
}
export const periodoActual = (hoy = new Date()) => { const d = diaChile(hoy); return `${d.slice(0, 4)}-${Number(d.slice(5, 7)) <= 6 ? 1 : 2}`; };
export function periodosRecientes(hoy = new Date()) {
  const [a, s] = periodoActual(hoy).split("-").map(Number);
  const out: string[] = [];
  let y = a, k = s + 1;
  if (k > 2) { y++; k = 1; }
  for (let i = 0; i < 5; i++) { out.push(`${y}-${k}`); k--; if (k < 1) { y--; k = 2; } }
  return out;
}
export const nombrePeriodo = (p: string) => {
  const r = rangoPeriodo(p);
  if (!r) return p;
  const f = (d: Date) => d.toLocaleDateString("es-CL", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
  return `${p} · ${f(r.desde)} al ${f(r.hasta)}`;
};

export function estadoDe(cumplen: number, aplicables: number): EstadoPunto {
  if (!aplicables) return "No aplica";
  const pc = Math.round((cumplen / aplicables) * 100);
  if (pc < UMBRAL) return "No cumple";
  if (pc === UMBRAL || (cumplen < aplicables && Math.round(((cumplen - 1) / aplicables) * 100) < UMBRAL)) return "En riesgo";
  return "Cumple";
}

const clave = (c: string, n: string) => `${c} · ${n}`;

export async function calcularDp42(tx: Tx, periodo: string, hoy = new Date()): Promise<Reporte> {
  const r = rangoPeriodo(periodo) ?? rangoPeriodo(periodoActual(hoy))!;
  const corte = new Date(Math.min(+hoy, +r.hasta + DIA - 1));
  const [puntos, practicas, actividades, pautas, marcas] = await Promise.all([
    tx.servicio.findMany({ where: { esPuntoVerificacion: true }, orderBy: [{ esDireccion: "desc" }, { nombre: "asc" }] }),
    tx.practica.findMany({
      where: { estado: { in: ROTANDO }, inicio: { lte: r.hasta }, termino: { gte: r.desde } },
      include: { alumno: true, evaluaciones: { where: { cerrada: true }, orderBy: { fecha: "desc" }, select: { fecha: true } } },
    }),
    tx.actividadPermitida.findMany(),
    tx.pautaSupervision.findMany({ select: { nombre: true, puntosVerificacionIds: true } }),
    tx.asistencia.groupBy({
      by: ["servicioId", "estado"],
      where: { fechaHora: { gte: r.desde, lt: new Date(Math.min(+corte, +hoy - 2 * DIA)) } },
      _count: true,
    }),
  ]);

  const actsDe = new Map<string, typeof actividades>();
  for (const a of actividades) actsDe.set(clave(a.carrera, a.nivel), [...(actsDe.get(clave(a.carrera, a.nivel)) ?? []), a]);

  /** EM 1 y 2 para un grupo de prácticas. */
  const em12 = (ps: typeof practicas): [Elemento, Elemento, { carrera: string; nivel: string; alumnos: number }[]] => {
    const grupos = new Map<string, { carrera: string; nivel: string; alumnos: number }>();
    for (const p of ps) {
      const k = clave(p.alumno.carrera, p.alumno.nivel);
      const g = grupos.get(k) ?? { carrera: p.alumno.carrera, nivel: p.alumno.nivel, alumnos: 0 };
      g.alumnos++;
      grupos.set(k, g);
    }
    const faltan = [...grupos.entries()].filter(([k]) => !actsDe.get(k)?.length).map(([, g]) => g);
    const sinNivel = [...grupos.keys()].flatMap((k) => (actsDe.get(k) ?? []).filter((a) => !a.nivelSupervision || a.nivelSupervision === SIN_DEFINIR));
    const e1: Elemento = faltan.length
      ? { ok: false, detalle: `Falta el listado de actividades de ${faltan.map((g) => clave(g.carrera, g.nivel)).join(", ")}` }
      : { ok: true, detalle: `${grupos.size} carrera${grupos.size === 1 ? "" : "s"} y nivel${grupos.size === 1 ? "" : "es"} con actividades definidas` };
    const e2: Elemento = faltan.length || sinNivel.length
      ? { ok: false, detalle: faltan.length ? "Sin actividades no hay nivel de supervisión definido" : `${sinNivel.length} actividad${sinNivel.length === 1 ? "" : "es"} sin nivel de supervisión` }
      : { ok: true, detalle: "Todas las actividades tienen su nivel de supervisión" };
    return [e1, e2, faltan];
  };

  const salida: Punto[] = [];
  for (const s of puntos) {
    const ps = s.esDireccion ? practicas : practicas.filter((p) => p.servicios.includes(s.id));
    const na: Elemento = { ok: null, detalle: "No aplica" };
    if (!ps.length) {
      salida.push({ id: s.id, nombre: s.nombre, esDireccion: s.esDireccion, alumnos: 0, em: [na, na, na, na], aplicables: 0, cumplen: 0, pc: 0, estado: "No aplica", falta: [], asistenciaPc: null, vencimientos: [] });
      continue;
    }
    const [e1, e2] = em12(ps);
    let e3 = na, e4 = na, asistenciaPc: number | null = null;
    const vencimientos: Vencimiento[] = [];
    if (!s.esDireccion) {
      const pauta = pautas.find((p) => !p.puntosVerificacionIds.length || p.puntosVerificacionIds.includes(s.id));
      const m = marcas.filter((x) => x.servicioId === s.id);
      const total = m.reduce((a, x) => a + x._count, 0);
      const hechas = m.filter((x) => x.estado !== "PENDIENTE").reduce((a, x) => a + x._count, 0);
      asistenciaPc = total ? Math.round((hechas / total) * 100) : null;
      e3 = !pauta
        ? { ok: false, detalle: "No hay pauta de supervisión para este punto" }
        : asistenciaPc !== null && asistenciaPc < META_ASISTENCIA
          ? { ok: false, detalle: `Asistencia validada a tiempo: ${asistenciaPc} % (meta ${META_ASISTENCIA} %)` }
          : { ok: true, detalle: asistenciaPc === null ? `Pauta “${pauta.nombre}” vigente; aún sin asistencia` : `Pauta vigente y ${asistenciaPc} % de la asistencia validada a tiempo` };

      // EM 4: una evaluación cerrada cada 30 días de práctica.
      let alDia = 0, exigibles = 0;
      for (const p of ps) {
        if (p.estado === "HABILITADO") continue;
        const ultima = p.evaluaciones[0]?.fecha;
        const vence = new Date(+(ultima ?? p.inicio) + PERIODO_EVAL_DIAS * DIA);
        if (p.estado === "EVALUADO") { exigibles++; if (ultima) alDia++; continue; }
        if (+corte - +p.inicio < PERIODO_EVAL_DIAS * DIA) { vencimientos.push({ practicaId: p.id, alumno: p.alumno.nombre, fecha: diaChile(vence), vencida: false, pauta: pauta?.nombre ?? "Pauta de supervisión" }); continue; }
        exigibles++;
        const vencida = +vence < +corte;
        if (!vencida) alDia++;
        vencimientos.push({ practicaId: p.id, alumno: p.alumno.nombre, fecha: diaChile(vence), vencida, pauta: pauta?.nombre ?? "Pauta de supervisión" });
      }
      vencimientos.sort((a, b) => a.fecha.localeCompare(b.fecha));
      const vencidas = exigibles - alDia;
      e4 = !exigibles
        ? { ok: true, detalle: "Ningún alumno cumple aún 30 días de práctica" }
        : vencidas
          ? { ok: false, detalle: `${vencidas} evaluaci${vencidas === 1 ? "ón periódica vencida" : "ones periódicas vencidas"} de ${exigibles}` }
          : { ok: true, detalle: `${exigibles} alumno${exigibles === 1 ? "" : "s"} con su evaluación al día` };
    }
    const em = [e1, e2, e3, e4];
    const ap = em.filter((e) => e.ok !== null);
    const cumplen = ap.filter((e) => e.ok).length;
    salida.push({
      id: s.id, nombre: s.nombre, esDireccion: s.esDireccion, alumnos: ps.length, em, aplicables: ap.length, cumplen,
      pc: Math.round((cumplen / ap.length) * 100), estado: estadoDe(cumplen, ap.length),
      falta: em.map((e, i) => (e.ok === false ? CORTO_EM[i] : null)).filter((x): x is string => !!x),
      asistenciaPc, vencimientos,
    });
  }
  const aplicables = salida.reduce((a, p) => a + p.aplicables, 0), cumplen = salida.reduce((a, p) => a + p.cumplen, 0);
  const pc = aplicables ? Math.round((cumplen / aplicables) * 100) : 0;
  const [, , sinActividades] = em12(practicas);
  const usadas = new Set(practicas.map((p) => clave(p.alumno.carrera, p.alumno.nivel)));
  const sinNivel = actividades.filter((a) => usadas.has(clave(a.carrera, a.nivel)) && (!a.nivelSupervision || a.nivelSupervision === SIN_DEFINIR));
  return { periodo, desde: r.desde, hasta: r.hasta, corte, puntos: salida, global: { pc, cumplen, aplicables, cumple: aplicables > 0 && pc >= UMBRAL }, sinActividades, sinNivel };
}
