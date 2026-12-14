"use client";
import { useActionState } from "react";
import { agregarUsuario, type Resultado } from "./acciones";

export function NuevoUsuario() {
  const [r, accion, enviando] = useActionState<Resultado, FormData>(agregarUsuario, null);
  return (
    <form action={accion} className="card">
      <h2>Agregar una persona</h2>
      {r?.error && <div className="err" role="alert" style={{ marginBottom: 12 }}>{r.error}</div>}
      {r && !r.error && (
        <div className="ok" role="status" style={{ marginBottom: 12 }}>
          {r.clave ? <>Listo. Clave temporal de {r.email}: <code>{r.clave}</code>. Cópiala ahora, no se vuelve a mostrar.</> : <>Listo. {r.email} ya tenía cuenta y ahora tiene acceso aquí.</>}
        </div>
      )}
      <div className="form3">
        <div><label className="l" htmlFor="nombre">Nombre completo</label><input className="f" id="nombre" name="nombre" required /></div>
        <div><label className="l" htmlFor="email">Correo</label><input className="f" id="email" name="email" type="email" required /></div>
        <div><label className="l" htmlFor="rol">Rol</label>
          <select className="f" id="rol" name="rol" defaultValue="JEFE_SERVICIO">
            <option value="CALIDAD">Calidad / encargado RAD</option>
            <option value="JEFE_SERVICIO">Jefe de servicio</option>
            <option value="SERVICIO_DESTINO">Servicio de destino</option>
            <option value="DIRECCION">Dirección o gerencia (solo lectura)</option>
          </select>
        </div>
      </div>
      <div className="btns" style={{ marginTop: 14 }}><button className="btn pri" disabled={enviando}>{enviando ? "Guardando…" : "Agregar"}</button></div>
    </form>
  );
}
