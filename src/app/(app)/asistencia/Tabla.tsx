"use client";
import { useActionState, useState } from "react";
import { validarAsistencias } from "./acciones";
import type { Resultado } from "@/components/FormAccion";

export type Fila = { clave: string; alumno: string; detalle: string; servicio: string; dia: string; entrada?: Marca; salida?: Marca };
type Marca = { id: string; hora: string; estado: string; motivo?: string | null };

const pill = (m?: Marca) => !m ? <span className="sm2" style={{ display: "inline" }}>—</span> : (
  <span style={{ whiteSpace: "nowrap" }}><a href={`/archivos/asistencia/${m.id}`} target="_blank" title="Ver foto">{m.hora}</a>{" "}
    <span className={`pill ${m.estado === "VALIDADO" ? "p-green" : m.estado === "RECHAZADO" ? "p-red" : "p-amber"}`} title={m.motivo ?? undefined}>{m.estado === "VALIDADO" ? "Validada" : m.estado === "RECHAZADO" ? "Rechazada" : "Pendiente"}</span></span>
);

export function Tabla({ filas, puedeValidar }: { filas: Fila[]; puedeValidar: boolean }) {
  const [r, enviar, enviando] = useActionState<Resultado, FormData>(validarAsistencias, null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const pendientes = (f: Fila) => [f.entrada, f.salida].filter((m): m is Marca => m?.estado === "PENDIENTE").map((m) => m.id);
  const todas = filas.flatMap(pendientes);
  const toggle = (ids: string[], on: boolean) => setSel((s) => { const n = new Set(s); ids.forEach((i) => (on ? n.add(i) : n.delete(i))); return n; });
  return (
    <form action={(fd) => { setSel(new Set()); return enviar(fd); }}>
      {[...sel].map((i) => <input key={i} type="hidden" name="ids" value={i} />)}
      {r?.error && <div className="err" role="alert" style={{ marginBottom: 12 }}>{r.error}</div>}
      {r?.ok && <div className="ok" role="status" style={{ marginBottom: 12 }}>{r.ok}</div>}
      {puedeValidar && todas.length > 0 && (
        <div className="tools">
          <label className="chk"><input type="checkbox" checked={sel.size === todas.length} onChange={(e) => toggle(todas, e.target.checked)} />Todas las pendientes ({todas.length})</label>
          <button className="btn pri" name="decision" value="validar" disabled={!sel.size || enviando}>Validar seleccionadas ({sel.size})</button>
          <input className="f" name="motivo" placeholder="Motivo si rechazas" style={{ width: 220, minHeight: 40 }} aria-label="Motivo del rechazo" />
          <button className="btn" name="decision" value="rechazar" disabled={!sel.size || enviando}>Rechazar</button>
        </div>
      )}
      <div className="tw">
        <table>
          <thead><tr>{puedeValidar && <th></th>}<th>Alumno</th><th>Servicio</th><th>Día</th><th>Entrada</th><th>Salida</th></tr></thead>
          <tbody>
            {filas.length === 0 && <tr><td colSpan={6} className="empty" style={{ padding: 30 }}>No hay marcas con este filtro.</td></tr>}
            {filas.map((f) => { const p = pendientes(f); return (
              <tr key={f.clave}>
                {puedeValidar && <td>{p.length > 0 && <input type="checkbox" aria-label={`Seleccionar ${f.alumno}`} checked={p.every((i) => sel.has(i))} onChange={(e) => toggle(p, e.target.checked)} />}</td>}
                <td><b style={{ fontWeight: 500 }}>{f.alumno}</b><span className="sm2">{f.detalle}</span></td>
                <td>{f.servicio}</td>
                <td style={{ whiteSpace: "nowrap" }}>{f.dia.split("-").reverse().join("-")}</td>
                <td>{pill(f.entrada)}</td>
                <td>{pill(f.salida)}</td>
              </tr>); })}
          </tbody>
        </table>
      </div>
    </form>
  );
}
