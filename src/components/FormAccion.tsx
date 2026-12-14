"use client";
import { useActionState } from "react";

export type Resultado = { error?: string; ok?: string } | null;

/** Formulario con mensaje de éxito o error, para cualquier Server Action. */
export function FormAccion({ accion, boton, children, className = "card", extra, reiniciar = true }: {
  accion: (r: Resultado, fd: FormData) => Promise<Resultado>;
  boton: string;
  children: React.ReactNode;
  className?: string;
  extra?: React.ReactNode;
  reiniciar?: boolean;
}) {
  const [r, enviar, enviando] = useActionState(accion, null);
  return (
    <form action={enviar} className={className} key={reiniciar && r?.ok ? r.ok : undefined}>
      {r?.error && <div className="err" role="alert" style={{ marginBottom: 12 }}>{r.error}</div>}
      {r?.ok && <div className="ok" role="status" style={{ marginBottom: 12 }}>{r.ok}</div>}
      {children}
      <div className="btns" style={{ marginTop: 14 }}>
        <button className="btn pri" disabled={enviando}>{enviando ? "Guardando…" : boton}</button>
        {extra}
      </div>
    </form>
  );
}
