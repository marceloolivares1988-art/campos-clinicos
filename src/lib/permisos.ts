import type { Rol } from "@prisma/client";

export type Modulo =
  | "inicio"
  | "alumnos"
  | "asistencia"
  | "supervision"
  | "requisitos"
  | "instituciones"
  | "cupos"
  | "pago"
  | "acreditacion"
  | "alertas"
  | "dashboards"
  | "configuracion"
  | "portal-alumnos"
  | "portal-inscribir"
  | "portal-asistencia"
  | "marcar"
  | "mi-ficha";

export const MODULOS: Record<Modulo, { titulo: string; fase: number; icono: string }> = {
  inicio: { titulo: "Inicio", fase: 1, icono: "home" },
  alumnos: { titulo: "Alumnos en práctica", fase: 2, icono: "users" },
  asistencia: { titulo: "Asistencia", fase: 3, icono: "cal" },
  supervision: { titulo: "Supervisión y evaluación", fase: 3, icono: "clip" },
  requisitos: { titulo: "Requisitos y pautas", fase: 2, icono: "doc" },
  instituciones: { titulo: "Instituciones y convenios", fase: 2, icono: "bld" },
  cupos: { titulo: "Cupos y servicios", fase: 2, icono: "grid" },
  pago: { titulo: "Asistencia para pago", fase: 3, icono: "pay" },
  acreditacion: { titulo: "Reportes de acreditación", fase: 4, icono: "shield" },
  alertas: { titulo: "Alertas DP 4.2", fase: 4, icono: "bell" },
  dashboards: { titulo: "Dashboards", fase: 4, icono: "chart" },
  configuracion: { titulo: "Configuración", fase: 1, icono: "gear" },
  "portal-alumnos": { titulo: "Mis alumnos", fase: 2, icono: "users" },
  "portal-inscribir": { titulo: "Inscribir alumno", fase: 2, icono: "doc" },
  "portal-asistencia": { titulo: "Asistencia de mis alumnos", fase: 3, icono: "cal" },
  marcar: { titulo: "Marcar asistencia", fase: 3, icono: "qr" },
  "mi-ficha": { titulo: "Mi ficha", fase: 2, icono: "users" },
};

/** Qué ve cada rol en su menú. Es también la regla que protege cada página. */
export const MENU: Record<Rol, Modulo[]> = {
  CALIDAD: [
    "inicio", "alumnos", "asistencia", "supervision", "requisitos", "instituciones",
    "cupos", "pago", "acreditacion", "alertas", "dashboards", "configuracion",
  ],
  JEFE_SERVICIO: ["inicio", "alumnos", "asistencia", "supervision"],
  SERVICIO_DESTINO: ["inicio", "alumnos"],
  INSTITUCION: ["portal-alumnos", "portal-inscribir", "portal-asistencia"],
  ALUMNO: ["marcar", "mi-ficha"],
  DIRECCION: ["inicio", "acreditacion", "dashboards"],
};

export const NOMBRE_ROL: Record<Rol, string> = {
  CALIDAD: "Calidad / encargado RAD",
  JEFE_SERVICIO: "Jefe de servicio",
  SERVICIO_DESTINO: "Servicio de destino",
  INSTITUCION: "Institución educacional",
  ALUMNO: "Alumno o médico en práctica",
  DIRECCION: "Dirección o gerencia",
};

export const puede = (rol: Rol, m: Modulo) => MENU[rol].includes(m);
export const inicioDe = (rol: Rol): Modulo => MENU[rol][0];
