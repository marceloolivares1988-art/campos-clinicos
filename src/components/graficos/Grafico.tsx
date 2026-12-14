"use client";
import { useEffect, useRef, useState } from "react";
import { agregar, DN, fmt, PAL, type Config, type Datos, type Serie } from "./datos";

/** Ancho disponible del contenedor (para dibujar el SVG a su medida). */
export function useAncho<T extends HTMLElement>(inicial = 600) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || inicial));
    ro.observe(el);
    setW(el.clientWidth || inicial);
    return () => ro.disconnect();
  }, [inicial]);
  return [ref, w] as const;
}

export function Leyenda({ series }: { series: { name: string }[] }) {
  return <div className="leg">{series.map((s, i) => <span key={s.name}><i style={{ background: PAL[i % 8] }} />{s.name}</span>)}</div>;
}

/** Columnas apiladas o líneas en SVG. */
export function Ejes({ labels, series, tipo, W, H = 230 }: { labels: string[]; series: Serie[]; tipo: "columnas" | "lineas"; W: number; H?: number }) {
  const tot = labels.map((_, i) => series.reduce((a, s) => a + s.vals[i], 0));
  const mx = Math.max(1, ...(tipo === "lineas" ? series.flatMap((s) => s.vals) : tot));
  const L = 48, B = 26, T = 14, w = Math.max(260, W), pw = w - L - 10, ph = H - B - T, n = labels.length;
  const y = (v: number) => T + ph - (v / mx) * ph, x = (i: number) => L + (pw * (i + 0.5)) / n;
  const bw = Math.min(46, (pw / n) * 0.6);
  return (
    <svg width={w} height={H} className="sv" role="img" aria-label="Gráfico">
      {[0, 0.5, 1].map((f) => { const t = Math.round(mx * f); return <g key={f}><line x1={L} x2={w - 10} y1={y(t)} y2={y(t)} stroke="#e3e8ef" /><text x={L - 6} y={y(t) + 4} textAnchor="end">{fmt(t)}</text></g>; })}
      {labels.map((l, i) => <text key={l} x={x(i)} y={H - 8} textAnchor="middle">{l.slice(0, w < 480 ? 6 : 14)}</text>)}
      {tipo === "lineas"
        ? series.map((s, j) => (
          <g key={s.name}>
            <polyline fill="none" stroke={PAL[j % 8]} strokeWidth={3} points={s.vals.map((v, i) => `${x(i)},${y(v)}`).join(" ")} />
            {s.vals.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={4} fill={PAL[j % 8]}><title>{`${s.name} · ${labels[i]}: ${fmt(v)}`}</title></circle>)}
          </g>
        ))
        : labels.map((l, i) => {
          let acc = 0;
          return <g key={l}>{series.map((s, j) => { const v = s.vals[i], r = <rect key={s.name} x={x(i) - bw / 2} y={y(acc + v)} width={bw} height={Math.max(0, y(acc) - y(acc + v))} fill={PAL[j % 8]} rx={2}><title>{`${s.name} · ${l}: ${fmt(v)}`}</title></rect>; acc += v; return r; })}</g>;
        })}
    </svg>
  );
}

/** Dibuja cualquier gráfico del constructor. */
export function Grafico({ c, d, alto }: { c: Config; d: Datos; alto?: number }) {
  const [ref, W] = useAncho<HTMLDivElement>();
  if (!c.meas) return <div className="empty" style={{ padding: "40px 10px" }}>Arrastra un campo verde a “¿Qué quieres medir?”</div>;
  const a = agregar(c, d), u = a.pct ? " %" : "";
  if (!a.labels.length) return <div className="empty" style={{ padding: "40px 10px" }}>No hay datos para esta combinación.</div>;
  const tot = a.labels.map((_, i) => a.series.reduce((s, x) => s + x.vals[i], 0));
  const mx = Math.max(1, ...tot), multi = a.series.length > 1;
  let cuerpo: React.ReactNode;
  if (c.type === "numero") {
    const g = a.pct ? Math.round(tot.reduce((x, y) => x + y, 0) / tot.length) : tot.reduce((x, y) => x + y, 0);
    cuerpo = <div className="bignum">{fmt(g)}{u}<small>{DN[c.meas]}{a.pct ? " promedio" : " en total"}</small></div>;
  } else if (c.type === "tabla") {
    cuerpo = (
      <div className="scroll"><table className="pv">
        <thead><tr><th>{DN[c.dim ?? "punto"]}</th>{a.series.map((s) => <th key={s.name} className="n">{s.name}</th>)}{multi && <th className="n">Total</th>}</tr></thead>
        <tbody>
          {a.labels.map((l, i) => <tr key={l}><td>{l}</td>{a.series.map((s) => <td key={s.name} className="n">{fmt(s.vals[i])}{u}</td>)}{multi && <td className="n"><b>{fmt(tot[i])}</b></td>}</tr>)}
          {!a.pct && <tr className="tot"><td>Total</td>{a.series.map((s) => <td key={s.name} className="n">{fmt(s.vals.reduce((x, y) => x + y, 0))}</td>)}{multi && <td className="n">{fmt(tot.reduce((x, y) => x + y, 0))}</td>}</tr>}
        </tbody>
      </table></div>
    );
  } else if (c.type === "barras") {
    cuerpo = (
      <>
        {multi && <Leyenda series={a.series} />}
        <div className="hb">{a.labels.map((l, i) => (
          <div key={l} className="hr">
            <span className="hl" title={l}>{l}</span>
            <div className="ht">
              {a.series.map((s, j) => s.vals[i] ? <i key={s.name} style={{ width: `${(s.vals[i] / (a.pct ? 100 : mx)) * 100}%`, background: a.pct ? (s.vals[i] >= 75 ? "var(--green)" : "var(--red)") : PAL[j % 8] }} title={`${s.name}: ${fmt(s.vals[i])}${u}`} /> : null)}
              {a.pct && <u style={{ left: "75%" }} />}
            </div>
            <b className="hv">{fmt(tot[i])}{u}</b>
          </div>
        ))}</div>
      </>
    );
  } else {
    cuerpo = <>{multi && <Leyenda series={a.series} />}<Ejes labels={a.labels} series={a.series} tipo={c.type} W={W} H={alto} /></>;
  }
  return <div ref={ref} className="chart">{cuerpo}</div>;
}
