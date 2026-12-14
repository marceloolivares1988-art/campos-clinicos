import { CrearClave } from "./CrearClave";

export default async function Token({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <div className="login">
      <div className="card">
        <img src="/logo.png" alt="CleverSalud" />
        <h1>Crea tu clave nueva</h1>
        <p className="lead">Al menos 10 caracteres, con letras y números.</p>
        <CrearClave token={token} />
      </div>
    </div>
  );
}
