"use client";
import Link from "next/link";
import { useActionState } from "react";
import { entrar } from "./acciones";

export function Formulario() {
  const [error, accion, enviando] = useActionState(entrar, null);
  return (
    <form action={accion} className="stack">
      {error && <div className="err" role="alert">{error}</div>}
      <div><label className="l" htmlFor="email">Correo</label><input className="f" id="email" name="email" type="email" autoComplete="username" required /></div>
      <div><label className="l" htmlFor="clave">Clave</label><input className="f" id="clave" name="clave" type="password" autoComplete="current-password" required /></div>
      <button className="btn pri" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
      <Link href="/recuperar" style={{ fontSize: 14, textAlign: "center" }}>¿Olvidaste tu clave?</Link>
    </form>
  );
}
