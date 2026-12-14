import { Icono } from "./Icono";

export function Cabecera({ icono, titulo, bajada, children }: { icono: string; titulo: string; bajada?: string; children?: React.ReactNode }) {
  return (
    <div className="head">
      <div>
        <h1><Icono n={icono} s={26} />{titulo}</h1>
        {bajada && <p className="lead">{bajada}</p>}
      </div>
      {children && <div className="btns">{children}</div>}
    </div>
  );
}
