"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { DatosPresentacion } from "@/lib/tablero";
import { Grafico } from "@/components/graficos/Grafico";
import { Presentacion, type Lamina } from "@/components/graficos/Presentacion";
import { aTabla, DIMS, DN, EJEMPLOS, hallazgo, MEAS, TIPOS, tituloDe, type Config, type Datos, type Dim, type Medida } from "@/components/graficos/datos";
import { Icono } from "@/components/Icono";
import { guardarGrafico, quitarGrafico } from "./acciones";
import { laminasPrestador } from "./laminas";

type Zona = "meas" | "dim" | "split";

export function Tablero({ prestador, panel, datos, pres }: { prestador: string; panel: { id: string; c: Config }[]; datos: Datos; pres: DatosPresentacion }) {
  const router = useRouter();
  const [cfg, setCfg] = useState<Config>({ ...EJEMPLOS[0] });
  const [titulo, setTitulo] = useState(EJEMPLOS[0].t ?? "");
  const [sobre, setSobre] = useState<Zona | null>(null);
  const [aviso, setAviso] = useState("");
  const [show, setShow] = useState<Lamina[] | null>(null);
  const [ocupado, empezar] = useTransition();
  const builder = useRef<HTMLDivElement>(null);
  const avisar = (t: string) => { setAviso(t); setTimeout(() => setAviso(""), 3500); };
  const valoresFiltro = useMemo(() => (cfg.fdim && cfg.fdim !== "punto" ? [...new Set(datos.hechos.map((h) => h[cfg.fdim as Exclude<Dim, "punto">]))].sort() : []), [cfg.fdim, datos.hechos]);

  const cambiar = (c: Config) => { setCfg(c); setTitulo(tituloDe({ ...c, t: null })); };
  const poner = (z: Zona, k: string) => {
    if (z === "meas") {
      const meas = k as Medida;
      cambiar(meas === "cum" ? { ...cfg, meas, dim: "punto", split: null } : { ...cfg, meas, dim: cfg.dim === "punto" || !cfg.dim ? "servicio" : cfg.dim });
    } else cambiar({ ...cfg, meas: cfg.meas === "cum" ? "alumnos" : cfg.meas, [z]: k as Dim });
  };
  const tocar = (k: string, tipo: "m" | "d") => (tipo === "m" ? poner("meas", k) : poner(!cfg.dim || cfg.dim === "punto" || cfg.split ? "dim" : "split", k));
  const soltar = (z: Zona, e: React.DragEvent) => {
    e.preventDefault();
    setSobre(null);
    const [k, tipo] = e.dataTransfer.getData("text/plain").split("|");
    if (!k) return;
    if ((z === "meas") !== (tipo === "m")) { avisar(tipo === "m" ? "Este campo va en “¿Qué quieres medir?”" : "Este campo va en “¿Agrupado por?” o “¿Separar por color?”"); return; }
    poner(z, k);
  };
  const actual = (): Config => ({ ...cfg, t: titulo.trim() || null });
  const unaLamina = (c: Config): Lamina => ({ marca: prestador, h: tituloDe(c), f: hallazgo(c, datos), cuerpo: (_W, H) => <Grafico c={c} d={datos} alto={H} /> });

  const copiar = async () => {
    if (!cfg.meas) return avisar("Primero elige qué medir");
    try { await navigator.clipboard.writeText(aTabla(cfg, datos)); avisar("Copiado. Pégalo en Excel con Ctrl+V"); } catch { avisar("No se pudo copiar en este navegador"); }
  };
  const descargar = () => {
    if (!cfg.meas) return avisar("Primero elige qué medir");
    const blob = new Blob(["﻿" + aTabla(cfg, datos, ";")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(titulo || "grafico").replace(/[^\p{L}\p{N} -]/gu, "").slice(0, 60)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const guardar = () => {
    if (!cfg.meas) return avisar("Primero elige qué medir");
    empezar(async () => { const r = await guardarGrafico(actual()); avisar(r.ok ?? r.error ?? ""); router.refresh(); scrollTo({ top: 0, behavior: "smooth" }); });
  };

  const zona = (z: Zona, label: string, tipo: "m" | "d", opcional = false) => {
    const v = cfg[z];
    return (
      <div className={`zone${v ? " full" : ""}${sobre === z ? " over" : ""}`} onDragOver={(e) => { e.preventDefault(); setSobre(z); }} onDragLeave={() => setSobre(null)} onDrop={(e) => soltar(z, e)}>
        <span className="zl">{label}{opcional && <em> (opcional)</em>}</span>
        {v ? <span className={`chipz ${tipo}`}>{DN[v]}<button type="button" aria-label="Quitar" onClick={() => cambiar({ ...cfg, [z]: null })}>×</button></span> : <span className="zh">Arrastra aquí o toca un campo</span>}
      </div>
    );
  };
  const chip = (k: string, l: string, tipo: "m" | "d") => (
    <span key={k} className={`chip ${tipo}`} draggable tabIndex={0} role="button"
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", `${k}|${tipo}`); e.dataTransfer.effectAllowed = "copy"; }}
      onClick={() => tocar(k, tipo)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tocar(k, tipo); } }}>{l}</span>
  );

  return (
    <>
      {aviso && <div className="ok" role="status" style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", zIndex: 50, boxShadow: "0 6px 24px rgba(0,0,0,.15)" }}>{aviso}</div>}
      <h2>Mi panel</h2>
      <div className="panel">
        {panel.length ? panel.map((p) => (
          <div key={p.id} className="card tile">
            <div className="th">
              <b>{tituloDe(p.c)}</b>
              <span>
                <button className="btn sm" onClick={() => setShow([unaLamina(p.c)])} title="Presentar este gráfico">▶ Presentar</button>
                <button className="btn sm" onClick={() => { cambiar(p.c); setTitulo(tituloDe(p.c)); builder.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>Editar</button>
                <button className="btn sm" aria-label="Quitar del panel" disabled={ocupado} onClick={() => empezar(async () => { await quitarGrafico(p.id); router.refresh(); avisar("Gráfico quitado del panel"); })}>×</button>
              </span>
            </div>
            <Grafico c={p.c} d={datos} />
          </div>
        )) : <div className="card empty">Tu panel está vacío. Crea un gráfico abajo y pulsa “Guardar en mi panel”.</div>}
      </div>

      <h2 style={{ marginTop: 26 }}>Crear un gráfico</h2>
      <p className="lead" style={{ margin: "-6px 0 12px" }}>Empieza con un ejemplo:</p>
      <div className="tpls">
        {EJEMPLOS.map((t) => <button key={t.t} className="tpl" onClick={() => { setCfg({ ...t }); setTitulo(t.t ?? ""); builder.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><Icono n={t.type === "tabla" ? "grid" : "chart"} s={18} /><span>{t.t}</span></button>)}
      </div>
      <div className="builder" ref={builder}>
        <div className="card fields">
          <b>Campos</b>
          <p className="sm2">Verde = lo que se cuenta. Azul = cómo se agrupa.</p>
          {MEAS.map(([k, l]) => chip(k, l, "m"))}
          <hr />
          {DIMS.map(([k, l]) => chip(k, l, "d"))}
        </div>
        <div className="card" style={{ margin: 0 }}>
          <div className="zones">
            {zona("meas", "1. ¿Qué quieres medir?", "m")}
            {zona("dim", "2. ¿Agrupado por?", "d")}
            {zona("split", "3. ¿Separar por color?", "d", true)}
            <div className="zone">
              <span className="zl">4. Filtrar <em>(opcional)</em></span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <select className="f" aria-label="Filtrar por" value={cfg.fdim ?? ""} onChange={(e) => setCfg({ ...cfg, fdim: (e.target.value || null) as Dim | null, fval: null })} style={{ width: "auto", minHeight: 36 }}>
                  <option value="">Sin filtro</option>{DIMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
                {cfg.fdim && <select className="f" aria-label="Valor del filtro" value={cfg.fval ?? ""} onChange={(e) => setCfg({ ...cfg, fval: e.target.value || null })} style={{ width: "auto", minHeight: 36 }}><option value="">Todos</option>{valoresFiltro.map((v) => <option key={v}>{v}</option>)}</select>}
              </div>
            </div>
          </div>
          <div className="types">{TIPOS.map(([k, l]) => <button key={k} className={`opt ${cfg.type === k ? "c1" : ""}`} onClick={() => setCfg({ ...cfg, type: k })}>{l}</button>)}</div>
          <label className="l" htmlFor="chtitle">Título</label>
          <input className="f" id="chtitle" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          <div style={{ marginTop: 12 }}><Grafico c={cfg} d={datos} /></div>
          <div className="btns" style={{ marginTop: 14 }}>
            <button className="btn pri" onClick={guardar} disabled={ocupado}>Guardar en mi panel</button>
            <button className="btn" onClick={() => (cfg.meas ? setShow([unaLamina(actual())]) : avisar("Primero elige qué medir"))}>▶ Presentar</button>
            <button className="btn" onClick={copiar}>Copiar para pegar en Excel</button>
            <button className="btn" onClick={descargar}>Descargar para Excel (.csv)</button>
          </div>
        </div>
      </div>

      <div className="card syspres" style={{ marginTop: 26 }}>
        <div><b>Hacer presentación</b><span className="sm2">9 láminas de {prestador}: instituciones educacionales, alumnos, cupos, asistencia, pauta DP 4.2, pago y pendientes. Se arma sola con los datos del día.</span></div>
        <button className="btn pri big" onClick={() => setShow(laminasPrestador(prestador, pres, datos))}>▶ Hacer presentación</button>
      </div>
      {show && <Presentacion laminas={show} onCerrar={() => setShow(null)} />}
    </>
  );
}
