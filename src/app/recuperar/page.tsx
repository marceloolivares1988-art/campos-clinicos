"use client";
import Link from "next/link";
import { useActionState } from "react";
import { pedirEnlace } from "./acciones";

export default function Recuperar() {
  const [r, accion, enviando] = useActionState(pedirEnlace, null);
  const [tipo, texto] = r ? [r.slice(0, r.indexOf(":")), r.slice(r.indexOf(":") + 1)] : [];
  return (
    <div className="login">
      <div className="card">
        <img src="/logo.png" alt="CleverSalud" />
        <h1>Recuperar mi clave</h1>
        <p className="lead">Te enviamos un enlace para crear una clave nueva.</p>
        <form action={accion} className="stack">
          {r && <div className={tipo === "ok" ? "ok" : "err"} role="status">{texto}</div>}
          <div><label className="l" htmlFor="email">Correo</label><input className="f" id="email" name="email" type="email" autoComplete="username" required /></div>
          <button className="btn pri" disabled={enviando}>{enviando ? "Enviando…" : "Enviar enlace"}</button>
        </form>
        <p style={{ textAlign: "center", marginTop: 12 }}><Link href="/login">Volver a entrar</Link></p>
      </div>
    </div>
  );
}
