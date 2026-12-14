import type { EstadoDocumento, EstadoPractica } from "@prisma/client";

const DIA = 86_400_000;

export const fecha = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }) : "—";

export const fechaHora = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Santiago" }) : "—";

/** Fecha de un <input type="date"> (AAAA-MM-DD) como medianoche UTC. */
export const desdeInput = (s: string) => new Date(`${s}T00:00:00Z`);
export const aInput = (d: Date) => d.toISOString().slice(0, 10);

/** Estado del convenio según sus fechas. Avisa 90 días antes del término. */
export function estadoConvenio(c: { inicio: Date; termino: Date } | null | undefined, hoy = new Date()): { texto: string; clase: string; vigente: boolean } {
  if (!c) return { texto: "Sin convenio", clase: "p-grey", vigente: false };
  if (c.inicio > hoy) return { texto: "Por iniciar", clase: "p-blue", vigente: false };
  const dias = Math.floor((c.termino.getTime() - hoy.getTime()) / DIA) + 1;
  if (dias <= 0) return { texto: "Vencido", clase: "p-red", vigente: false };
  if (dias <= 90) return { texto: `Por vencer · ${dias} días`, clase: "p-amber", vigente: true };
  return { texto: "Vigente", clase: "p-green", vigente: true };
}

export const ESTADO_PRACTICA: Record<EstadoPractica, [string, string]> = {
  INSCRITO: ["Inscrito", "p-grey"],
  DOCUMENTACION_PENDIENTE: ["Documentación pendiente", "p-amber"],
  EN_REVISION: ["En revisión", "p-violet"],
  HABILITADO: ["Habilitado", "p-blue"],
  EN_PRACTICA: ["En práctica", "p-green"],
  EVALUADO: ["Evaluado", "p-grey"],
  RECHAZADO: ["Rechazado", "p-red"],
};

export const ESTADO_DOC: Record<EstadoDocumento, [string, string]> = {
  PENDIENTE: ["Por revisar", "p-amber"],
  APROBADO: ["Aprobado", "p-green"],
  RECHAZADO: ["Rechazado", "p-red"],
};

/** Valida un RUT chileno (con o sin puntos) y lo devuelve normalizado: 12.345.678-5 */
export function normalizarRut(rut: string): string | null {
  const limpio = rut.replace(/[.\s-]/g, "").toUpperCase();
  const m = /^(\d{7,8})([\dK])$/.exec(limpio);
  if (!m) return null;
  let s = 0, k = 2;
  for (const d of m[1].split("").reverse()) { s += +d * k; k = k === 7 ? 2 : k + 1; }
  const v = 11 - (s % 11);
  const dv = v === 11 ? "0" : v === 10 ? "K" : String(v);
  if (dv !== m[2]) return null;
  return `${Number(m[1]).toLocaleString("es-CL")}-${dv}`;
}

export const CARRERAS = ["Medicina", "Enfermería", "Obstetricia", "Kinesiología", "Nutrición", "Tecnología médica", "TENS"];
