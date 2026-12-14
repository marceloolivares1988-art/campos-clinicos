"use client";
import type { DatosPresentacion } from "@/lib/tablero";
import { Ejes, Grafico, Leyenda } from "@/components/graficos/Grafico";
import { agregar, fmt, hallazgo, type Config, type Datos } from "@/components/graficos/datos";
import type { Lamina } from "@/components/graficos/Presentacion";

const EST = ["Inscrito", "Documentación pendiente", "En revisión", "Habilitado", "En práctica", "Evaluado", "Rechazado"];
const ECOL = ["#94a3b8", "var(--red)", "#d97706", "#0ea5e9", "var(--green)", "#6366f1", "#7f1d1d"];
const EMN = ["EM 1", "EM 2", "EM 3", "EM 4"];
const colCum = (g: number) => (g >= 75 ? "var(--green)" : "var(--red)");

const Barra = ({ v, max, color }: { v: number; max: number; color: string }) => (
  <span className="sb"><i style={{ width: `${Math.min(100, (v / Math.max(1, max)) * 100)}%`, background: color }} /></span>
);
const Pastilla = ({ t, ok }: { t: string; ok: boolean | null }) => <span className={`pill ${ok === null ? "p-grey" : ok ? "p-green" : "p-amber"}`}>{t}</span>;

/** Las 9 láminas de "Hacer presentación", con los datos del día del prestador. */
export function laminasPrestador(nombre: string, p: DatosPresentacion, d: Datos): Lamina[] {
  const marca = nombre, corto = nombre.split(" · ")[0];
  const tot = p.est.reduce((a, b) => a + b, 0);
  const g = p.dp.global;
  const venc = p.instituciones.filter((i) => !i.vigente || /vencer/i.test(i.convenio));
  const mxI = Math.max(1, ...p.instituciones.map((i) => i.cupos));
  const L: Lamina[] = [];

  L.push({
    marca, h: nombre,
    f: venc.length ? `Atención: ${venc.map((i) => `${i.nombre} (${i.convenio.toLowerCase()})`).join(", ")}.` : "Todos los convenios están vigentes.",
    cuerpo: () => (
      <>
        <div className="sk">
          <div className="skc"><p>Instituciones</p><b>{p.instituciones.length}</b><small>{p.instituciones.filter((i) => i.vigente).length} con convenio vigente</small></div>
          <div className="skc"><p>Alumnos</p><b>{tot}</b><small>{p.est[4]} en práctica · {p.est[1]} con documentos pendientes</small></div>
          <div className="skc"><p>Cupos usados</p><b>{p.instituciones.reduce((a, i) => a + i.alumnos, 0)} de {p.cupos.reduce((a, c) => a + c.capacidad, 0)}</b><small>Suma de todos los servicios</small></div>
          <div className={`skc ${g.aplicables ? (g.cumple ? "g" : "r") : ""}`}><p>Cumplimiento DP 4.2</p><b>{g.aplicables ? `${g.pc} %` : "—"}</b><small>{g.aplicables ? (g.cumple ? "Cumple el 75 %" : "Bajo el 75 %") : "Sin datos aún"}</small></div>
        </div>
        <table className="st"><thead><tr><th>Institución educacional</th><th>Carreras</th><th>Alumnos / cupos</th><th>Convenio</th></tr></thead>
          <tbody>{p.instituciones.map((i) => (
            <tr key={i.nombre}><td><b>{i.nombre}</b><small>{i.tipo}</small></td><td>{i.carreras}</td><td><Barra v={i.alumnos} max={mxI} color="var(--blue)" /> {i.alumnos} / {i.cupos}</td><td><Pastilla t={i.convenio} ok={i.vigente && !/vencer/i.test(i.convenio)} /></td></tr>
          ))}</tbody>
        </table>
      </>
    ),
  });

  const mE = Math.max(1, ...p.est);
  L.push({
    marca, h: `Alumnos de ${corto} por estado`,
    f: tot ? `${p.est[4]} de ${tot} alumnos están en práctica hoy. ${p.est[1] ? `${p.est[1]} tienen documentación pendiente.` : "Nadie tiene documentación pendiente."}` : "Todavía no hay alumnos inscritos.",
    cuerpo: () => <div className="hb" style={{ fontSize: 18 }}>{EST.map((e, j) => <div key={e} className="hr"><span className="hl">{e}</span><div className="ht"><i style={{ width: `${(p.est[j] / mE) * 100}%`, background: ECOL[j] }} /></div><b className="hv">{p.est[j]}</b></div>)}</div>,
  });

  const cI: Config = { meas: "alumnos", dim: "inst", split: "estado", type: "barras" };
  L.push({ marca, h: "Alumnos de este mes, por institución", f: hallazgo(cI, d), cuerpo: () => <Grafico c={cI} d={d} /> });
  const cC: Config = { meas: "alumnos", dim: "carrera", split: "servicio", type: "barras" };
  L.push({ marca, h: "Alumnos de este mes, por carrera y servicio", f: hallazgo(cC, d), cuerpo: () => <Grafico c={cC} d={d} /> });

  const llenos = p.cupos.filter((c) => c.usados >= c.capacidad);
  L.push({
    marca, h: "Cupos y ocupación por servicio",
    f: !p.cupos.length ? "Todavía no hay cupos definidos." : llenos.length ? `${llenos.length} de ${p.cupos.length} cupos están completos: ${llenos.slice(0, 4).map((c) => `${c.servicio} (${c.carrera})`).join(", ")}${llenos.length > 4 ? "…" : ""}.` : "Hay cupos disponibles en todos los servicios.",
    cuerpo: () => (
      <table className={`st${p.cupos.length > 6 ? " sm" : ""}`}><thead><tr><th>Servicio</th><th>Carrera · nivel</th><th>Instituciones</th><th>Ocupación</th><th>DP 4.2</th></tr></thead>
        <tbody>{p.cupos.map((c, k) => (
          <tr key={k}><td><b>{c.servicio}</b></td><td>{c.carrera}<small>{c.nivel}</small></td><td>{c.instituciones}</td><td><Barra v={c.usados} max={c.capacidad} color={c.usados >= c.capacidad ? "#d97706" : "var(--blue)"} /> {c.usados} / {c.capacidad}</td><td>{c.punto ? "Punto de verificación" : "Solo registro"}</td></tr>
        ))}</tbody>
      </table>
    ),
  });

  const cA: Config = { meas: "dias", dim: "mes", split: "carrera", type: "columnas" };
  const hayAsis = agregar({ ...cA, split: null }, d).series[0]?.vals.some((v) => v > 0);
  L.push({
    marca, h: "Asistencia validada por carrera, mes a mes",
    f: hayAsis ? hallazgo({ ...cA, split: null }, d) : "Aún no hay asistencia validada: los alumnos todavía no comienzan su rotación.",
    cuerpo: (W, H) => {
      if (!hayAsis) return <div className="psempty">Sin asistencia validada todavía.<small>Esta lámina se llena sola cuando los jefes de servicio validen el primer día de práctica.</small></div>;
      const a = agregar(cA, d);
      return <><Leyenda series={a.series} /><Ejes labels={a.labels} series={a.series} tipo="columnas" W={W} H={H} /></>;
    },
  });

  const bajo = p.dp.puntos.filter((x) => x.estado === "No cumple");
  L.push({
    marca, h: "Cumplimiento pauta DP 4.2",
    f: g.aplicables ? `Cumplimiento global ${g.pc} %. ${bajo.length ? `Bajo el 75 %: ${bajo.map((x) => x.nombre).join(", ")}.` : "Todos los puntos cumplen el 75 %."}` : "Aún sin datos: no hay alumnos rotando en los puntos de verificación.",
    cuerpo: () => (
      <table className="st cm"><thead><tr><th>Punto de verificación</th>{EMN.map((e) => <th key={e}>{e}</th>)}<th>Resultado</th></tr></thead>
        <tbody>{p.dp.puntos.map((x) => (
          <tr key={x.nombre}><td><b>{x.nombre}</b></td>{x.em.map((e, k) => <td key={k} className={`c ${e === null ? "na" : e ? "ok" : "no"}`}>{e === null ? "No aplica" : e ? "✓" : "✗"}</td>)}
            <td>{x.estado === "No aplica" ? "No aplica" : <><Barra v={x.pc} max={100} color={colCum(x.pc)} /> {x.pc} %</>}</td></tr>
        ))}</tbody>
      </table>
    ),
  });

  const mH = Math.max(1, ...p.pago.map((r) => r.horas));
  L.push({
    marca, h: `Asistencia para pago · ${p.mesPago}`,
    f: p.pago.length ? `${fmt(p.pago.reduce((a, r) => a + r.horas, 0))} horas validadas. ${p.pago.filter((r) => r.estado === "Listo para pago").length} de ${p.pago.length} instituciones listas para pago.` : "Todavía no hay asistencia para pago: se genera al cierre del primer mes de práctica.",
    cuerpo: () => p.pago.length ? (
      <table className="st"><thead><tr><th>Institución</th><th>Alumnos</th><th>Horas validadas</th><th>Sin validar</th><th>Conformidad</th><th>Estado</th></tr></thead>
        <tbody>{p.pago.map((r) => (
          <tr key={r.nombre}><td><b>{r.nombre}</b></td><td className="n">{r.alumnos}</td><td><Barra v={r.horas} max={mH} color="var(--blue)" /> {fmt(r.horas)} h</td><td className="n" style={{ color: r.pendientes ? "var(--red)" : "inherit" }}>{r.pendientes}</td><td>{r.conformidad}</td><td><span className={`pill ${r.estado === "Listo para pago" ? "p-green" : r.estado.startsWith("Con") ? "p-amber" : "p-blue"}`}>{r.estado}</span></td></tr>
        ))}</tbody>
      </table>
    ) : <div className="psempty">Sin pagos aún.<small>{p.instituciones.length} instituciones con convenio esperan su primer cierre mensual.</small></div>,
  });

  L.push({
    marca, h: `Qué hay que resolver en ${corto}`,
    f: p.pendientes.length ? `${p.pendientes.length} tema${p.pendientes.length === 1 ? "" : "s"} pendiente${p.pendientes.length === 1 ? "" : "s"}.` : "Nada pendiente.",
    cuerpo: () => p.pendientes.length ? <ul className="sp">{p.pendientes.slice(0, 12).map((x) => <li key={x}>{x}</li>)}{p.pendientes.length > 12 && <li>Y {p.pendientes.length - 12} más.</li>}</ul> : <div className="psempty">Todo al día.</div>,
  });
  return L;
}
