// Definición de las alertas DP 4.2 (se usa en el servidor y en la pantalla de edición).

export type DestinoAlerta = "CALIDAD" | "DIRECCION" | "JEFE_SERVICIO";
export type ReglaBase = {
  clave: string;
  ev: string;
  flujo: string;
  porPunto: boolean;
  destinos: DestinoAlerta[];
  cuando: string;
  opciones: string[];
  asunto: string;
  cuerpo: string;
  boton: string;
  ruta: string;
  ejemplo: Record<string, string>;
};

export const NOMBRE_DESTINO: Record<DestinoAlerta, string> = { CALIDAD: "Calidad", DIRECCION: "Dirección", JEFE_SERVICIO: "Jefe del servicio" };

export const INMEDIATO = "Inmediato";
export const DIARIA = "Revisión diaria a las 08:00";
export const SEMANAL = "Resumen semanal los lunes";
export const AL_INSCRIBIR = "Al inscribir al alumno";
export const MENSUAL = "Primer día hábil del mes";
export const CADA_LUNES = "Cada lunes";
export const ANTES_3 = "3 días antes y el día del vencimiento";
export const ANTES_7 = "7 días antes y el día del vencimiento";

export const REGLAS_BASE: ReglaBase[] = [
  { clave: "global", ev: "El prestador deja de cumplir la DP 4.2", flujo: "Cumplimiento global bajo 75 %", porPunto: false, destinos: ["CALIDAD", "DIRECCION"], cuando: INMEDIATO, opciones: [INMEDIATO, DIARIA],
    asunto: "Alerta DP 4.2: el cumplimiento global bajó a {pc}", cuerpo: "El cumplimiento global de la característica DP 4.2 es {pc} ({el}), bajo el umbral de 75 %.\n\nPuntos que no cumplen: {puntos}.", boton: "Ver reporte DP 4.2", ruta: "/acreditacion",
    ejemplo: { pc: "72 %", el: "16 de 22 elementos", puntos: "Obstetricia, Medicina" } },
  { clave: "punto_bajo", ev: "Punto de verificación bajo el umbral", flujo: "Un servicio queda bajo 75 %", porPunto: true, destinos: ["JEFE_SERVICIO", "CALIDAD"], cuando: INMEDIATO, opciones: [INMEDIATO, DIARIA],
    asunto: "{punto} no cumple la DP 4.2 ({pc})", cuerpo: "{punto} cumple el {pc} de sus elementos medibles, bajo el umbral de 75 %.\n\nFalta: {falta}.", boton: "Ver qué falta", ruta: "/acreditacion",
    ejemplo: { punto: "Obstetricia", pc: "50 %", falta: "programa de supervisión (EM 3) y evaluaciones periódicas vencidas (EM 4)" } },
  { clave: "punto_riesgo", ev: "Punto de verificación en riesgo", flujo: "Justo en el límite: un elemento más y cae", porPunto: true, destinos: ["JEFE_SERVICIO", "CALIDAD"], cuando: SEMANAL, opciones: [INMEDIATO, SEMANAL],
    asunto: "{punto} está en el límite de la DP 4.2", cuerpo: "{punto} está en {pc}. Si falla un elemento más, queda bajo el umbral.\n\nPróximo vencimiento: {prox}.", boton: "Ver evaluaciones", ruta: "/supervision",
    ejemplo: { punto: "Medicina", pc: "75 %", prox: "2 evaluaciones periódicas vencen el 17-12-2026" } },
  { clave: "em12", ev: "EM 1 y 2: falta listado de actividades", flujo: "Carrera y nivel con alumnos sin actividades ni nivel de supervisión definidos", porPunto: false, destinos: ["CALIDAD"], cuando: AL_INSCRIBIR, opciones: [AL_INSCRIBIR, DIARIA],
    asunto: "Falta el listado de actividades para {carrera}", cuerpo: "Hay alumnos de {carrera} en práctica, pero no existe el listado vigente de actividades permitidas o su nivel de supervisión (EM 1 y 2).", boton: "Definir actividades", ruta: "/requisitos#actividades",
    ejemplo: { carrera: "Nutrición · Práctica profesional" } },
  { clave: "em3", ev: "EM 3: programa o asistencia incompletos", flujo: "Servicio sin pauta de supervisión, o con asistencia validada bajo 90 %", porPunto: true, destinos: ["JEFE_SERVICIO", "CALIDAD"], cuando: DIARIA, opciones: [DIARIA, SEMANAL],
    asunto: "{punto}: programa de supervisión incompleto", cuerpo: "{punto} no cumple el elemento medible 3: {detalle}.\n\nAsistencia validada a tiempo: {asis}.", boton: "Validar asistencia", ruta: "/asistencia",
    ejemplo: { punto: "Obstetricia", detalle: "no hay pauta de supervisión para este punto", asis: "81 %" } },
  { clave: "em4", ev: "EM 4: evaluación periódica por vencer o vencida", flujo: "Una evaluación cerrada cada 30 días de práctica", porPunto: true, destinos: ["JEFE_SERVICIO", "CALIDAD"], cuando: ANTES_7, opciones: [ANTES_3, ANTES_7],
    asunto: "Evaluación de {alumno} vence el {fecha}", cuerpo: "La pauta {pauta} de {alumno} en {servicio} vence el {fecha}.\n\nSi vence sin aplicarse, {servicio} deja de cumplir el elemento medible 4.", boton: "Aplicar pauta", ruta: "/supervision",
    ejemplo: { alumno: "Matías Alonso Vera Cortés", fecha: "17-12-2026", pauta: "Pauta de supervisión de práctica clínica", servicio: "Pediatría" } },
  { clave: "resumen", ev: "Resumen mensual DP 4.2", flujo: "Estado por punto de verificación, con el PDF adjunto", porPunto: false, destinos: ["DIRECCION", "CALIDAD"], cuando: MENSUAL, opciones: [MENSUAL, CADA_LUNES],
    asunto: "Cumplimiento DP 4.2 de {mes}: {pc}", cuerpo: "Cumplimiento global de {mes}: {pc} (umbral 75 %).\n\n{detalle}\n\nSe adjunta el reporte en PDF para la carpeta de acreditación.", boton: "Ver reporte", ruta: "/acreditacion",
    ejemplo: { mes: "noviembre 2026", pc: "82 %", detalle: "5 de 6 puntos cumplen. Obstetricia bajo el umbral." } },
];

export const baseDe = (clave: string) => REGLAS_BASE.find((r) => r.clave === clave);
