"use client";
import { useActionState } from "react";
import { cambiarClave } from "./acciones";

export function Formulario() {
  const [error, accion, enviando] = useActionState(cambiarClave, null);
  return (
    <form action={accion} className="stack">
      {error && <div className="err" role="alert">{error}</div>}
      <div><label className="l" htmlFor="actual">Clave actual (o la temporal que te llegó)</label><input className="f" id="actual" name="actual" type="password" autoComplete="current-password" required /></div>
      <div><label className="l" htmlFor="nueva">Clave nueva</label><input className="f" id="nueva" name="nueva" type="password" autoComplete="new-password" minLength={10} required /></div>
      <div><label className="l" htmlFor="repetir">Repite la clave nueva</label><input className="f" id="repetir" name="repetir" type="password" autoComplete="new-password" minLength={10} required /></div>
      <p className="sm2" style={{ margin: 0 }}>Al menos 10 caracteres, con letras y números.</p>
      <button className="btn pri" disabled={enviando}>{enviando ? "Guardando…" : "Guardar clave"}</button>
    </form>
  );
}
