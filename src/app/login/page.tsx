import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/auth";
import { Formulario } from "./Formulario";

export default async function Login() {
  if (await usuarioActual()) redirect("/");
  return (
    <div className="login">
      <div className="card">
        <img src="/logo.png" alt="CleverSalud" />
        <h1>Campos Clínicos</h1>
        <p className="lead">Coordinación docente y gestión de campos clínicos</p>
        <Formulario />
      </div>
    </div>
  );
}
