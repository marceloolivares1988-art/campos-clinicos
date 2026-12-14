import Link from "next/link";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { Formulario } from "./Formulario";

export default async function Clave() {
  const u = await usuarioActual();
  if (!u) redirect("/login");
  return (
    <div className="login">
      <div className="card">
        <img src="/logo.png" alt="CleverSalud" />
        <h1>{u.debeCambiarClave ? "Crea tu clave" : "Cambiar mi clave"}</h1>
        <p className="lead">{u.debeCambiarClave ? "Entraste con una clave temporal. Crea una propia para seguir." : u.email}</p>
        <Formulario />
        {!u.debeCambiarClave && <p style={{ textAlign: "center", marginTop: 12 }}><Link href="/">Volver</Link></p>}
      </div>
    </div>
  );
}
