import Link from "next/link";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { NOMBRE_ROL } from "@/lib/permisos";
import { cambiarContexto, salir } from "../acciones";

export default async function Elegir() {
  const u = await usuarioActual();
  if (!u) redirect("/login");
  return (
    <div className="login">
      <div className="card">
        <img src="/logo.png" alt="CleverSalud" />
        <h1>¿Dónde vas a trabajar?</h1>
        <p className="lead">Hola, {u.nombre.split(" ")[0]}. Elige el prestador y el rol.</p>
        {u.membresias.length === 0 ? (
          <div className="err">Tu cuenta no tiene acceso a ningún prestador. Pide acceso al Departamento de Calidad.</div>
        ) : (
          <div className="roles">
            {u.membresias.map((m) => (
              <form key={m.id} action={cambiarContexto}>
                <input type="hidden" name="m" value={m.id} />
                <button className="btn" style={{ width: "100%", justifyContent: "space-between", minHeight: 56, whiteSpace: "normal", textAlign: "left" }}>
                  <span><b>{m.prestador.nombre}</b><span className="sm2">{NOMBRE_ROL[m.rol]}</span></span><span>→</span>
                </button>
              </form>
            ))}
          </div>
        )}
        <div className="btns" style={{ marginTop: 16, justifyContent: "space-between" }}>
          {u.esAdminRanvi ? <Link className="btn sm" href="/admin">Admin Ranvi</Link> : <span />}
          <form action={salir}><button className="btn sm">Cerrar sesión</button></form>
        </div>
      </div>
    </div>
  );
}
