"use client";
import { useActionState } from "react";
import { crearPrestador, type Resultado } from "./acciones";

export function Formulario() {
  const [r, accion, enviando] = useActionState<Resultado, FormData>(crearPrestador, null);
  return (
    <form action={accion} className="card">
      {r?.error && <div className="err" role="alert" style={{ marginBottom: 12 }}>{r.error}</div>}
      {r?.ok && <div className="ok" role="status" style={{ marginBottom: 12 }}>{r.ok}{r.clave && <> Clave temporal: <code>{r.clave}</code>. Cópiala ahora, no se vuelve a mostrar.</>}</div>}
      <div className="form3">
        <div><label className="l" htmlFor="nombre">Nombre del prestador</label><input className="f" id="nombre" name="nombre" required /></div>
        <div><label className="l" htmlFor="slug">Dirección corta</label><input className="f" id="slug" name="slug" placeholder="ej.: puertoclaro" required /></div>
        <div><label className="l" htmlFor="tipo">Tipo</label>
          <select className="f" id="tipo" name="tipo" defaultValue="Clínica"><option>Clínica</option><option>Hospital</option><option>Centro médico</option></select>
        </div>
        <div><label className="l" htmlFor="adminNombre">Quién lo administra</label><input className="f" id="adminNombre" name="adminNombre" required /></div>
        <div><label className="l" htmlFor="adminEmail">Su correo</label><input className="f" id="adminEmail" name="adminEmail" type="email" required /></div>
      </div>
      <div className="btns" style={{ marginTop: 14 }}><button className="btn pri" disabled={enviando}>{enviando ? "Creando…" : "Crear prestador"}</button></div>
    </form>
  );
}
