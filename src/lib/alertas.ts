import "server-only";
import type { AlertaRegla, Prestador, Rol } from "@prisma/client";
import { conPrestador, prisma, type Tx } from "./db";
import { diaChile } from "./asistencia";
import { armarCorreo, enviarCorreo, type Adjunto } from "./correo";
import { calcularDp42, CORTO_EM, periodoActual, type Punto, type Reporte } from "./dp42";
import { fecha } from "./formato";
import { pdfDp42 } from "./reporteDp42";
import { nombreMes } from "./pago";
import {
  ANTES_3, CADA_LUNES, DIARIA, MENSUAL, REGLAS_BASE, SEMANAL, baseDe, type DestinoAlerta, type ReglaBase,
} from "./alertasBase";

const TZ = "America/Santiago";
type P = Pick<Prestador, "id" | "nombre">;
const DIA = 86_400_000;

/** Reglas del prestador; las que faltan se crean con la plantilla original. */
export async function reglasDe(tx: Tx, prestadorId: string) {
  const hay = await tx.alertaRegla.findMany();
  const faltan = REGLAS_BASE.filter((b) => !hay.some((r) => r.clave === b.clave));
  if (faltan.length) {
    await tx.alertaRegla.createMany({ data: faltan.map((b) => ({ prestadorId, clave: b.clave, destinos: b.destinos, copia: [], asunto: b.asunto, cuerpo: b.cuerpo, boton: b.boton, cuando: b.cuando })), skipDuplicates: true });
    return tx.alertaRegla.findMany();
  }
  return hay;
}

/** Correos de las personas con esos roles en el prestador (y, para el jefe, de ese servicio). */
export async function correosDe(prestadorId: string, destinos: string[], servicioId?: string) {
  const roles = destinos.filter((d): d is DestinoAlerta => ["CALIDAD", "DIRECCION", "JEFE_SERVICIO"].includes(d));
  if (!roles.length) return [];
  const ms = await prisma.membresia.findMany({
    where: { prestadorId, activo: true, OR: roles.map((rol) => (rol === "JEFE_SERVICIO" ? { rol, ...(servicioId ? { servicioId } : {}) } : { rol: rol as Rol })) },
    include: { usuario: { select: { email: true } } },
  });
  return [...new Set(ms.map((m) => m.usuario.email))];
}

const hora = (d: Date) => Number(d.toLocaleString("en-US", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }));
const diaSemana = (d: Date) => new Date(`${diaChile(d)}T12:00:00Z`).getUTCDay();
const lunesDe = (d: Date) => diaChile(new Date(+new Date(`${diaChile(d)}T12:00:00Z`) - ((diaSemana(d) + 6) % 7) * DIA));
function primerDiaHabil(d: Date) {
  const mes = diaChile(d).slice(0, 7);
  for (let i = 1; i <= 7; i++) {
    const x = new Date(`${mes}-0${i}T12:00:00Z`);
    if (x.getUTCDay() !== 0 && x.getUTCDay() !== 6) return `${mes}-0${i}`;
  }
  return `${mes}-01`;
}

/** ¿Toca revisar esta regla ahora? Devuelve el sufijo que evita repetir el aviso en el mismo período. */
function turno(cuando: string, ahora: Date): string | null {
  const dia = diaChile(ahora);
  if (cuando === DIARIA) return hora(ahora) >= 8 ? dia : null;
  if (cuando === SEMANAL || cuando === CADA_LUNES) return diaSemana(ahora) === 1 && hora(ahora) >= 8 ? `S${lunesDe(ahora)}` : null;
  if (cuando === MENSUAL) return dia === primerDiaHabil(ahora) && hora(ahora) >= 8 ? `M${dia.slice(0, 7)}` : null;
  return dia; // inmediato o al inscribir: se revisa en cada pasada, una vez al día como máximo
}

const pc = (n: number) => `${n} %`;
const faltaDe = (p: Punto) => p.em.map((e, i) => (e.ok === false ? `${e.detalle.charAt(0).toLowerCase()}${e.detalle.slice(1)} (${CORTO_EM[i]})` : null)).filter(Boolean).join("; ");
function proximo(p: Punto) {
  const v = p.vencimientos.filter((x) => !x.vencida);
  if (!v.length) return "no hay evaluaciones por vencer";
  const f = v[0].fecha, n = v.filter((x) => x.fecha === f).length;
  return `${n} evaluaci${n === 1 ? "ón periódica vence" : "ones periódicas vencen"} el ${fecha(f)}`;
}
const detalleResumen = (rep: Reporte) => {
  const ap = rep.puntos.filter((p) => p.estado !== "No aplica");
  const bajo = ap.filter((p) => p.estado === "No cumple");
  return `${ap.length - bajo.length} de ${ap.length} puntos cumplen.${bajo.length ? ` Bajo el umbral: ${bajo.map((p) => p.nombre).join(", ")}.` : ""}`;
};

type Aviso = { firma: string; vars: Record<string, string>; servicioId?: string; adjuntos?: Adjunto[] };

/** Qué avisos genera una regla con el estado actual. */
async function avisosDe(tx: Tx, prestador: P, r: AlertaRegla, rep: Reporte, ahora: Date, sufijo: string): Promise<Aviso[]> {
  const ap = rep.puntos.filter((p) => p.estado !== "No aplica");
  switch (r.clave) {
    case "global":
      if (!rep.global.aplicables || rep.global.cumple) return [];
      return [{ firma: `global|${sufijo}`, vars: { pc: pc(rep.global.pc), el: `${rep.global.cumplen} de ${rep.global.aplicables} elementos`, puntos: ap.filter((p) => p.estado === "No cumple").map((p) => p.nombre).join(", ") || "ninguno" } }];
    case "punto_bajo":
      return ap.filter((p) => p.estado === "No cumple").map((p) => ({ firma: `punto_bajo|${p.id}|${sufijo}`, servicioId: p.esDireccion ? undefined : p.id, vars: { punto: p.nombre, pc: pc(p.pc), falta: faltaDe(p) } }));
    case "punto_riesgo":
      return ap.filter((p) => p.estado === "En riesgo").map((p) => ({ firma: `punto_riesgo|${p.id}|${sufijo}`, servicioId: p.esDireccion ? undefined : p.id, vars: { punto: p.nombre, pc: pc(p.pc), prox: proximo(p) } }));
    case "em12": {
      const grupos = [...rep.sinActividades.map((g) => `${g.carrera} · ${g.nivel}`), ...new Set(rep.sinNivel.map((a) => `${a.carrera} · ${a.nivel}`))];
      return [...new Set(grupos)].map((carrera) => ({ firma: `em12|${carrera}|${sufijo}`, vars: { carrera } }));
    }
    case "em3":
      return ap.filter((p) => p.em[2].ok === false).map((p) => ({ firma: `em3|${p.id}|${sufijo}`, servicioId: p.id, vars: { punto: p.nombre, detalle: p.em[2].detalle.charAt(0).toLowerCase() + p.em[2].detalle.slice(1), asis: p.asistenciaPc === null ? "sin registros" : pc(p.asistenciaPc) } }));
    case "em4": {
      const dias = r.cuando === ANTES_3 ? 3 : 7;
      const hoy = diaChile(ahora);
      const out: Aviso[] = [];
      for (const p of ap) for (const v of p.vencimientos) {
        const faltan = Math.round((+new Date(`${v.fecha}T12:00:00Z`) - +new Date(`${hoy}T12:00:00Z`)) / DIA);
        if (faltan > dias) continue;
        const vars = { alumno: v.alumno, fecha: fecha(v.fecha), pauta: v.pauta, servicio: p.nombre };
        out.push({ firma: `em4|${v.practicaId}|${p.id}|${v.fecha}|${faltan > 0 ? "antes" : "dia"}`, servicioId: p.id, vars });
      }
      return out;
    }
    case "resumen": {
      if (!rep.global.aplicables) return [];
      const mesAnterior = diaChile(new Date(+new Date(`${diaChile(ahora).slice(0, 7)}-01T12:00:00Z`) - DIA)).slice(0, 7);
      const mes = r.cuando === MENSUAL ? nombreMes(mesAnterior).toLowerCase() : `la semana del ${fecha(lunesDe(ahora))}`;
      const pdf = await pdfDp42(tx, { prestador: prestador.nombre, periodo: rep.periodo, generadoPor: "el sistema (envío automático)", rep });
      return [{ firma: `resumen|${sufijo}`, vars: { mes, pc: pc(rep.global.pc), detalle: detalleResumen(rep) }, adjuntos: [{ filename: `Reporte-DP42-${rep.periodo}.pdf`, content: pdf, contentType: "application/pdf" }] }];
    }
  }
  return [];
}

type Preparado = { clave: string; firma: string; prueba: boolean; para: string[]; asunto: string; html: string; texto: string; adjuntos?: Adjunto[] };

async function preparar(prestador: P, r: AlertaRegla, base: ReglaBase, a: Aviso, prueba?: string): Promise<Preparado> {
  const para = prueba ? [prueba] : [...(await correosDe(prestador.id, r.destinos, a.servicioId)), ...r.copia];
  const c = armarCorreo({ prestador: prestador.nombre, asunto: r.asunto, cuerpo: r.cuerpo, boton: r.boton, ruta: base.ruta, vars: a.vars });
  return { clave: r.clave, firma: a.firma, prueba: !!prueba, para, asunto: prueba ? `[Prueba] ${c.asunto}` : c.asunto, html: c.html, texto: c.texto, adjuntos: a.adjuntos };
}

/** Envía fuera de la transacción (el correo puede tardar) y luego deja el registro en el historial. */
async function despachar(prestadorId: string, items: Preparado[]) {
  const res = [];
  for (const it of items) {
    const r = await enviarCorreo({ para: it.para, asunto: it.asunto, html: it.html, texto: it.texto, adjuntos: it.adjuntos });
    await conPrestador(prestadorId, (tx) => tx.alertaEnvio.create({ data: { prestadorId, clave: it.clave, firma: it.firma, asunto: it.asunto, para: it.para.join(", ") || "—", estado: r.estado, detalle: r.detalle, prueba: it.prueba } }));
    res.push(r);
  }
  return res;
}

/** Revisa todas las alertas DP 4.2 de un prestador y envía las que correspondan (sin repetir). */
export async function revisarAlertas(prestador: P, ahora = new Date()) {
  const items = await conPrestador(prestador.id, async (tx) => {
    const reglas = (await reglasDe(tx, prestador.id)).filter((r) => r.activa);
    if (!reglas.length) return [];
    const rep = await calcularDp42(tx, periodoActual(ahora), ahora);
    const out: Preparado[] = [];
    for (const r of reglas) {
      const base = baseDe(r.clave);
      const sufijo = turno(r.cuando, ahora);
      if (!base || !sufijo) continue;
      for (const a of await avisosDe(tx, prestador, r, rep, ahora, sufijo)) {
        if (await tx.alertaEnvio.findFirst({ where: { firma: a.firma, prueba: false }, select: { id: true } })) continue;
        out.push(await preparar(prestador, r, base, a));
      }
    }
    return out;
  }, 30_000);
  await despachar(prestador.id, items);
  return items.length;
}

/** Correo de prueba de una regla, con datos reales si los hay y, si no, con los de ejemplo. */
export async function enviarPruebaAlerta(prestador: P, clave: string, casilla: string) {
  const it = await conPrestador(prestador.id, async (tx) => {
    const r = (await reglasDe(tx, prestador.id)).find((x) => x.clave === clave);
    const base = baseDe(clave);
    if (!r || !base) return null;
    const rep = await calcularDp42(tx, periodoActual());
    const reales = await avisosDe(tx, prestador, r, rep, new Date(), "prueba");
    const a = reales[0] ?? { firma: `${clave}|prueba`, vars: base.ejemplo };
    return preparar(prestador, r, base, { ...a, firma: `${a.firma}|prueba|${Date.now()}` }, casilla);
  }, 30_000);
  if (!it) return { estado: "error" as const, detalle: "No se encontró la alerta." };
  return (await despachar(prestador.id, [it]))[0];
}

/** Valores para la vista previa: los del primer aviso real de cada regla, o los de ejemplo. */
export async function ejemplosReales(tx: Tx, prestador: P, reglas: AlertaRegla[], rep: Reporte) {
  const out: Record<string, Record<string, string>> = {};
  for (const r of reglas) {
    if (r.clave === "resumen") {
      out[r.clave] = { mes: nombreMes(diaChile(new Date(+new Date() - 28 * DIA)).slice(0, 7)).toLowerCase(), pc: pc(rep.global.pc), detalle: detalleResumen(rep) };
      continue;
    }
    const a = (await avisosDe(tx, prestador, r, rep, new Date(), "vista"))[0];
    out[r.clave] = a?.vars ?? baseDe(r.clave)?.ejemplo ?? {};
  }
  return out;
}

// ---------- Correos de los flujos (cola de Notificacion) ----------

const RUTA_POR_DEFECTO: Record<string, string> = { servicio: "/alumnos", institucion: "/portal-alumnos", jefe: "/asistencia", rol: "/inicio", correo: "/login" };

async function correosDeNotificacion(prestadorId: string, destinatario: string) {
  const [tipo, valor = ""] = destinatario.split(":");
  if (tipo === "correo") return [valor];
  const where =
    tipo === "servicio" ? { OR: [{ rol: "CALIDAD" as Rol }, { rol: { in: ["JEFE_SERVICIO", "SERVICIO_DESTINO"] as Rol[] }, servicioId: { in: valor.split(",").filter(Boolean) } }] }
      : tipo === "institucion" ? { rol: "INSTITUCION" as Rol, institucionId: valor }
        : tipo === "jefe" ? { rol: "JEFE_SERVICIO" as Rol, servicioId: valor }
          : tipo === "rol" ? { rol: valor as Rol }
            : null;
  if (!where) return [];
  const ms = await prisma.membresia.findMany({ where: { prestadorId, activo: true, ...where }, include: { usuario: { select: { email: true } } } });
  // Un servicio sin jefe registrado: el aviso le llega a Calidad.
  if (!ms.length && tipo === "jefe") return correosDe(prestadorId, ["CALIDAD"]);
  return [...new Set(ms.map((m) => m.usuario.email))];
}

/** Envía los avisos pendientes de los flujos (documentos, cierres, recordatorios). */
export async function procesarCola(prestador: P) {
  const pend = await conPrestador(prestador.id, (tx) => tx.notificacion.findMany({ where: { estado: "pendiente" }, orderBy: { creadaEn: "asc" }, take: 200 }));
  for (const n of pend) {
    const para = await correosDeNotificacion(prestador.id, n.destinatario);
    const c = armarCorreo({ prestador: prestador.nombre, asunto: n.evento, cuerpo: `${n.evento}.\n\nEntra al sistema de Campos Clínicos para verlo.`, boton: "Abrir Campos Clínicos", ruta: n.enlace ?? RUTA_POR_DEFECTO[n.destinatario.split(":")[0]] ?? "/" });
    const r = await enviarCorreo({ para, asunto: c.asunto, html: c.html, texto: c.texto });
    await conPrestador(prestador.id, (tx) => tx.notificacion.update({ where: { id: n.id }, data: { estado: r.estado, detalle: r.detalle, enviadaEn: r.estado === "enviado" ? new Date() : null, canal: "correo" } }));
  }
  return pend.length;
}

/** Recordatorio diario (20:00) a cada jefe de servicio con asistencia por validar. */
export async function recordarAsistencia(prestador: P, ahora = new Date()) {
  if (hora(ahora) < 20) return 0;
  return conPrestador(prestador.id, async (tx) => {
    const pend = await tx.asistencia.groupBy({ by: ["servicioId"], where: { estado: "PENDIENTE" }, _count: true });
    let n = 0;
    for (const g of pend) {
      const destinatario = `jefe:${g.servicioId}`;
      if (await tx.notificacion.findFirst({ where: { destinatario, creadaEn: { gte: new Date(+ahora - 20 * 3600_000) } }, select: { id: true } })) continue;
      const s = await tx.servicio.findUnique({ where: { id: g.servicioId }, select: { nombre: true } });
      await tx.notificacion.create({ data: { prestadorId: prestador.id, destinatario, evento: `Tienes ${g._count} marca${g._count === 1 ? "" : "s"} de asistencia por validar en ${s?.nombre ?? "tu servicio"}`, enlace: "/asistencia" } });
      n++;
    }
    return n;
  });
}

/** Aviso de "falta listado de actividades" al inscribir, si la regla está en "Al inscribir al alumno". Se llama después de guardar. */
export async function avisarSinActividades(prestador: P, carrera: string, nivel: string) {
  const it = await conPrestador(prestador.id, async (tx) => {
    if (await tx.actividadPermitida.findFirst({ where: { carrera, nivel }, select: { id: true } })) return null;
    const base = baseDe("em12")!;
    const r = (await reglasDe(tx, prestador.id)).find((x) => x.clave === "em12");
    if (!r?.activa || r.cuando !== base.opciones[0]) return null;
    const firma = `em12|${carrera} · ${nivel}|${diaChile(new Date())}`;
    if (await tx.alertaEnvio.findFirst({ where: { firma, prueba: false }, select: { id: true } })) return null;
    return preparar(prestador, r, base, { firma, vars: { carrera: `${carrera} · ${nivel}` } });
  });
  if (it) await despachar(prestador.id, [it]);
}
