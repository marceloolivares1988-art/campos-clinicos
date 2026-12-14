"use client";
import { Fragment, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { NOMBRE_DESTINO, type DestinoAlerta, type ReglaBase } from "@/lib/alertasBase";
import type { Resultado } from "@/components/FormAccion";
import { cambiarActiva, enviarPrueba, guardarPlantilla, restablecerPlantilla } from "./acciones";

type Regla = Omit<ReglaBase, "destinos"> & { activa: boolean; destinos: string[]; copia: string[]; editada: boolean; original: { asunto: string; cuerpo: string; boton: string } };
type Borrador = { destinos: string[]; copia: string; asunto: string; cuerpo: string; boton: string; cuando: string };

const borradorDe = (r: Regla): Borrador => ({ destinos: r.destinos, copia: r.copia.join(", "), asunto: r.asunto, cuerpo: r.cuerpo, boton: r.boton, cuando: r.cuando });

/** Texto con {variables} reemplazadas, en negrita como en el correo de verdad. */
function Relleno({ t, v }: { t: string; v: Record<string, string> }) {
  const partes = t.split(/(\{\w+\})/g);
  return <>{partes.map((p, i) => { const m = /^\{(\w+)\}$/.exec(p); return m && m[1] in v ? <b key={i}>{v[m[1]]}</b> : <Fragment key={i}>{p}</Fragment>; })}</>;
}

export function EditorAlertas({ reglas, casilla: casillaInicial, de, prestador, personas }: {
  reglas: Regla[]; casilla: string; de: string; prestador: string; personas: Record<DestinoAlerta, number>;
}) {
  const router = useRouter();
  const [sel, setSel] = useState(0);
  const [borr, setBorr] = useState<Borrador[]>(() => reglas.map(borradorDe));
  const [casilla, setCasilla] = useState(casillaInicial);
  const [msg, setMsg] = useState<Resultado>(null);
  const [ocupado, empezar] = useTransition();
  const cuerpoRef = useRef<HTMLTextAreaElement>(null);
  const r = reglas[sel], b = borr[sel];
  const cambiado = JSON.stringify(b) !== JSON.stringify(borradorDe(r));
  const set = (k: keyof Borrador, v: Borrador[keyof Borrador]) => setBorr((x) => x.map((y, i) => (i === sel ? { ...y, [k]: v } : y)));
  const correr = (f: () => Promise<Resultado>) => empezar(async () => { const res = await f(); setMsg(res); router.refresh(); });

  const guardar = () => correr(() => guardarPlantilla({ clave: r.clave, destinos: b.destinos as DestinoAlerta[], copia: b.copia.split(/[,;\s]+/).filter(Boolean), asunto: b.asunto, cuerpo: b.cuerpo, boton: b.boton, cuando: b.cuando }));
  const insertarVar = (k: string) => {
    const el = cuerpoRef.current, t = `{${k}}`;
    if (!el) return set("cuerpo", b.cuerpo + t);
    const i = el.selectionStart ?? b.cuerpo.length, j = el.selectionEnd ?? i;
    set("cuerpo", b.cuerpo.slice(0, i) + t + b.cuerpo.slice(j));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(i + t.length, i + t.length); });
  };
  const paraTexto = [
    ...b.destinos.map((d) => `${NOMBRE_DESTINO[d as DestinoAlerta]}${d === "JEFE_SERVICIO" && r.porPunto ? " (del servicio afectado)" : ""} · ${personas[d as DestinoAlerta]} persona${personas[d as DestinoAlerta] === 1 ? "" : "s"}`),
    ...b.copia.split(/[,;\s]+/).filter(Boolean),
  ].join(", ") || "Sin destinatarios";

  return (
    <>
      <h2>Qué alerta y a quién</h2>
      <div className="tw">
        <table>
          <thead><tr><th>Activa</th><th>Alerta</th><th>Destinatarios</th><th>Cuándo</th></tr></thead>
          <tbody>
            {reglas.map((x, i) => (
              <tr key={x.clave} className="click" onClick={() => { setSel(i); setMsg(null); }} style={i === sel ? { background: "#f3f8ff" } : undefined}>
                <td onClick={(e) => e.stopPropagation()}>
                  <label className="sw"><input type="checkbox" checked={x.activa} disabled={ocupado} onChange={(e) => correr(() => cambiarActiva(x.clave, e.target.checked))} aria-label={`Activar ${x.ev}`} /><i /></label>
                </td>
                <td><b style={{ fontWeight: 500 }}>{x.ev}</b><span className="sm2">{x.flujo}</span></td>
                <td>{[...x.destinos.map((d) => NOMBRE_DESTINO[d as DestinoAlerta]), ...x.copia].join(", ")}</td>
                <td>{x.cuando}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="head" style={{ margin: "22px 0 10px" }}>
        <h2 style={{ margin: 0 }}>Correo: {r.ev} <span className={`pill ${r.activa ? "p-green" : "p-grey"}`}>{r.activa ? "Activa" : "Apagada"}</span></h2>
        <span className="sm2" style={{ display: "inline" }}>{cambiado ? "Hay cambios sin guardar" : r.editada ? "Plantilla editada" : "Plantilla original"}</span>
      </div>
      {msg?.ok && <div className="ok" role="status" style={{ marginBottom: 12 }}>{msg.ok}</div>}
      {msg?.error && <div className="err" role="alert" style={{ marginBottom: 12 }}>{msg.error}</div>}
      <div className="split" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
        <div className="card" style={{ margin: 0 }}>
          <h2>Editar plantilla</h2>
          <p className="l">Para</p>
          <div className="chips">
            {(["CALIDAD", "DIRECCION", "JEFE_SERVICIO"] as DestinoAlerta[]).map((d) => (
              <label key={d} className="chk"><input type="checkbox" checked={b.destinos.includes(d)} onChange={(e) => set("destinos", e.target.checked ? [...b.destinos, d] : b.destinos.filter((x) => x !== d))} />{NOMBRE_DESTINO[d]}{d === "JEFE_SERVICIO" && r.porPunto ? " del servicio" : ""}</label>
            ))}
          </div>
          <label className="l" htmlFor="ed-copia" style={{ marginTop: 12 }}>Con copia a <span className="sm2" style={{ display: "inline" }}>(otros correos, separados por coma)</span></label>
          <input className="f" id="ed-copia" value={b.copia} onChange={(e) => set("copia", e.target.value)} placeholder="nombre@clinica.cl" />
          <label className="l" htmlFor="ed-asunto" style={{ marginTop: 12 }}>Asunto</label>
          <input className="f" id="ed-asunto" value={b.asunto} onChange={(e) => set("asunto", e.target.value)} />
          <label className="l" htmlFor="ed-cuerpo" style={{ marginTop: 12 }}>Texto del correo</label>
          <textarea className="f" id="ed-cuerpo" ref={cuerpoRef} rows={7} value={b.cuerpo} onChange={(e) => set("cuerpo", e.target.value)} />
          <p className="sm2" style={{ margin: "6px 0 0" }}>Separa párrafos con una línea en blanco. Variables que se reemplazan solas:{" "}
            {Object.keys(r.ejemplo).map((k) => <button key={k} type="button" className="btn sm" onClick={() => insertarVar(k)} style={{ minHeight: 28, padding: "2px 8px", margin: "3px 2px 0 0" }}>{`{${k}}`}</button>)}
          </p>
          <label className="l" htmlFor="ed-boton" style={{ marginTop: 12 }}>Texto del botón</label>
          <input className="f" id="ed-boton" value={b.boton} onChange={(e) => set("boton", e.target.value)} />
          <div className="form3" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", marginTop: 12 }}>
            <div><label className="l" htmlFor="ed-cuando">Cuándo se envía</label><select className="f" id="ed-cuando" value={b.cuando} onChange={(e) => set("cuando", e.target.value)}>{r.opciones.map((o) => <option key={o}>{o}</option>)}</select></div>
            <div><label className="l" htmlFor="ed-prueba">Casilla de prueba</label><input className="f" id="ed-prueba" type="email" value={casilla} onChange={(e) => setCasilla(e.target.value)} /></div>
          </div>
          <div className="btns" style={{ marginTop: 14 }}>
            <button type="button" className="btn pri" disabled={ocupado || !cambiado} onClick={guardar}>{ocupado ? "Guardando…" : "Guardar plantilla"}</button>
            <button type="button" className="btn" disabled={ocupado} onClick={() => correr(() => enviarPrueba(r.clave, casilla))}>Enviar prueba</button>
            <button type="button" className="btn" disabled={ocupado} onClick={() => { setBorr((x) => x.map((y, i) => (i === sel ? { ...y, ...r.original } : y))); correr(() => restablecerPlantilla(r.clave)); }}>Restablecer plantilla</button>
          </div>
          {cambiado && <p className="sm2" style={{ marginTop: 8 }}>La prueba usa la plantilla guardada. Guarda antes de probar.</p>}
        </div>
        <div className="card" style={{ margin: 0, position: "sticky", top: 16 }}>
          <h2>Vista previa</h2>
          <div className="mailp">
            <p><span>De</span>{de}</p>
            <p><span>Para</span>{paraTexto}</p>
            <p><span>Asunto</span><b><Relleno t={b.asunto} v={r.ejemplo} /></b></p>
            <div className="mb">
              {b.cuerpo.split(/\n\s*\n/).filter((x) => x.trim()).map((p, i) => <p key={i} style={{ whiteSpace: "pre-line" }}><Relleno t={p.trim()} v={r.ejemplo} /></p>)}
              <p style={{ marginTop: 14 }}><span className="btn sm pri">{b.boton}</span></p>
              <p className="sm2">{prestador} · Aviso automático del módulo Campos Clínicos. No respondas este correo.</p>
            </div>
          </div>
          <p className="sm2" style={{ marginTop: 8 }}>Las variables muestran datos de hoy cuando la alerta aplica; si no, datos de ejemplo.</p>
        </div>
      </div>
    </>
  );
}
