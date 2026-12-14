import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { Formulario } from "./Formulario";

export default async function Login({ searchParams }: { searchParams: Promise<{ clave?: string }> }) {
  const ok = (await searchParams).clave === "ok";
  if (await usuarioActual()) redirect("/");
  return (
    <div className="login">
      <div className="card">
        <img src="/logo.png" alt="CleverSalud" />
        <h1>Campos Clínicos</h1>
        <p className="lead">Coordinación docente y gestión de campos clínicos</p>
        {ok && <div className="ok" role="status" style={{ marginBottom: 12 }}>Tu clave nueva quedó guardada. Entra con ella.</div>}
        <Formulario />
      </div>
    </div>
  );
}
