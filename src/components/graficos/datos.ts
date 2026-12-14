// Datos y cálculo de los gráficos (se usa en el navegador y en el servidor).

export type Hecho = { pid: string; servicio: string; carrera: string; inst: string; estado: string; mes: string; dias: number; horas: number; pend: number };
export type PuntoCum = { nombre: string; pc: number; estado: string; em: (boolean | null)[] };
export type Datos = { hechos: Hecho[]; meses: string[]; puntos: PuntoCum[] };

export type Dim = "servicio" | "carrera" | "inst" | "estado" | "mes" | "punto";
export type Medida = "alumnos" | "dias" | "horas" | "pend" | "cum";
export type Tipo = "barras" | "columnas" | "lineas" | "tabla" | "numero";
export type Config = { t?: string | null; meas: Medida | null; dim: Dim | null; split?: Dim | null; fdim?: Dim | null; fval?: string | null; type: Tipo };

export const DIMS: [Dim, string][] = [["servicio", "Servicio"], ["carrera", "Carrera"], ["inst", "Institución"], ["estado", "Estado del alumno"], ["mes", "Mes"]];
export const MEAS: [Medida, string][] = [["alumnos", "N.º de alumnos"], ["dias", "Días de asistencia validados"], ["horas", "Horas validadas"], ["pend", "Documentos pendientes"], ["cum", "Cumplimiento DP 4.2 (%)"]];
export const TIPOS: [Tipo, string][] = [["barras", "Barras"], ["columnas", "Columnas"], ["lineas", "Líneas"], ["tabla", "Tabla dinámica"], ["numero", "Número"]];
export const DN: Record<string, string> = Object.fromEntries([...DIMS, ...MEAS, ["punto", "Punto de verificación"]]);
export const PAL = ["#1d6ff2", "#ea6a2f", "#1a8a3f", "#7c3aed", "#d97706", "#0891b2", "#be185d", "#64748b"];

export const EJEMPLOS: Config[] = [
  { t: "¿Cuántos alumnos hay por servicio?", meas: "alumnos", dim: "servicio", type: "barras" },
  { t: "Asistencia validada mes a mes", meas: "dias", dim: "mes", type: "lineas" },
  { t: "Cumplimiento DP 4.2 por punto", meas: "cum", dim: "punto", type: "barras" },
  { t: "Alumnos por institución y estado", meas: "alumnos", dim: "inst", split: "estado", type: "barras" },
  { t: "Horas validadas por carrera y mes", meas: "horas", dim: "mes", split: "carrera", type: "columnas" },
  { t: "Documentos pendientes por institución", meas: "pend", dim: "inst", type: "tabla" },
];

export const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString("es-CL");
export const tituloDe = (c: Config) => c.t || (c.meas ? `${DN[c.meas]}${c.dim ? ` por ${DN[c.dim].toLowerCase()}` : ""}${c.split ? ` y ${DN[c.split].toLowerCase()}` : ""}` : "Nuevo gráfico");

export type Serie = { name: string; vals: number[] };
export type Agregado = { labels: string[]; series: Serie[]; pct?: boolean };

/** Suma la medida por categoría (y por color, si hay "separar por"). Los alumnos se cuentan sin repetir. */
export function agregar(c: Config, d: Datos): Agregado {
  if (!c.meas) return { labels: [], series: [] };
  if (c.meas === "cum") return { labels: d.puntos.map((p) => p.nombre), series: [{ name: "Cumplimiento", vals: d.puntos.map((p) => p.pc) }], pct: true };
  const dim = (c.dim && c.dim !== "punto" ? c.dim : "servicio") as Exclude<Dim, "punto">;
  const split = c.split && c.split !== "punto" && c.split !== dim ? (c.split as Exclude<Dim, "punto">) : null;
  let rows = d.hechos;
  if (c.fdim && c.fdim !== "punto" && c.fval) rows = rows.filter((r) => r[c.fdim as Exclude<Dim, "punto">] === c.fval);
  // Alumnos y documentos son una foto: si no se agrupa por mes, se mira el mes actual.
  if ((c.meas === "alumnos" || c.meas === "pend") && dim !== "mes" && split !== "mes") rows = rows.filter((r) => r.mes === d.meses[d.meses.length - 1]);
  const celdas = new Map<string, Map<string, { n: number; pids: Set<string> }>>();
  for (const r of rows) {
    const l = r[dim], s = split ? r[split] : "";
    const m = celdas.get(l) ?? new Map();
    const x = m.get(s) ?? { n: 0, pids: new Set<string>() };
    if (c.meas === "alumnos") x.pids.add(r.pid); else x.n += r[c.meas];
    m.set(s, x);
    celdas.set(l, m);
  }
  const val = (l: string, s: string) => { const x = celdas.get(l)?.get(s); return x ? (c.meas === "alumnos" ? x.pids.size : Math.round(x.n * 10) / 10) : 0; };
  const nombres = split ? [...new Set(rows.map((r) => r[split]))] : [""];
  const total = (l: string) => nombres.reduce((a, s) => a + val(l, s), 0);
  let labels = dim === "mes" ? d.meses.filter((m) => celdas.has(m) || c.meas !== "alumnos") : [...celdas.keys()].sort((a, b) => total(b) - total(a));
  if (dim === "mes" && !labels.length) labels = [];
  if (split === "mes") nombres.sort((a, b) => d.meses.indexOf(a) - d.meses.indexOf(b));
  else nombres.sort((a, b) => labels.reduce((t, l) => t + val(l, b), 0) - labels.reduce((t, l) => t + val(l, a), 0));
  return { labels, series: nombres.map((s) => ({ name: split ? s : DN[c.meas!], vals: labels.map((l) => val(l, s)) })) };
}

/** Frase con el hallazgo principal, para la lámina. */
export function hallazgo(c: Config, d: Datos) {
  if (!c.meas) return "";
  const a = agregar(c, d);
  if (!a.labels.length) return "No hay datos para esta combinación.";
  const tot = a.labels.map((_, i) => a.series.reduce((s, x) => s + x.vals[i], 0));
  if (a.pct) {
    const bajo = a.labels.filter((_, i) => tot[i] < 75);
    return bajo.length ? `${bajo.length} de ${a.labels.length} puntos de verificación están bajo el 75 % exigido: ${bajo.slice(0, 3).join(", ")}${bajo.length > 3 ? "…" : ""}.` : "Todos los puntos de verificación cumplen el 75 % exigido.";
  }
  const suma = tot.reduce((x, y) => x + y, 0);
  if (c.type === "numero") return `${fmt(suma)} ${DN[c.meas].toLowerCase()} en total.`;
  if (c.dim === "mes" && tot.length > 1) { const x = tot[0], y = tot[tot.length - 1]; return `De ${a.labels[0]} a ${a.labels[a.labels.length - 1]}: ${y >= x ? "sube" : "baja"} de ${fmt(x)} a ${fmt(y)}.`; }
  const k = tot.indexOf(Math.max(...tot));
  return `${a.labels[k]} concentra ${fmt(tot[k])} de ${fmt(suma)} (${Math.round((tot[k] / Math.max(1, suma)) * 100)} %).`;
}

/** Texto separado por tabuladores, para pegar en Excel. */
export function aTabla(c: Config, d: Datos, sep = "\t") {
  const a = agregar(c, d);
  const limpio = (x: string | number) => String(x).replace(/[\t\n;]/g, " ");
  return [[DN[c.dim ?? "punto"] ?? "Categoría", ...a.series.map((s) => s.name)].map(limpio).join(sep), ...a.labels.map((l, i) => [l, ...a.series.map((s) => s.vals[i])].map(limpio).join(sep))].join("\n");
}
