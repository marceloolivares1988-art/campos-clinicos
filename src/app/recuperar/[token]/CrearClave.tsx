"use client";
import Link from "next/link";
import { useActionState } from "react";
import { crearClave } from "../acciones";

export function CrearClave({ token }: { token: string }) {
  const [error, accion, enviando] = useActionState(crearClave.bind(null, token), null);
  return (
    <form action={accion} className="stack">
      {error && <div className="err" role="alert">{error} {error.includes("venció") && <Link href="/recuperar">Pedir otro enlace</Link>}</div>}
      <div><label className="l" htmlFor="nueva">Clave nueva</label><input className="f" id="nueva" name="nueva" type="password" autoComplete="new-password" minLength={10} required /></div>
      <div><label className="l" htmlFor="repetir">Repítela</label><input className="f" id="repetir" name="repetir" type="password" autoComplete="new-password" minLength={10} required /></div>
      <button className="btn pri" disabled={enviando}>{enviando ? "Guardando…" : "Guardar clave"}</button>
    </form>
  );
}
