"use client";
import { useActionState, useState } from "react";
import { marcar } from "./acciones";
import type { Resultado } from "@/components/FormAccion";

/** Cámara del teléfono (frontal) + envío. En el teléfono, el input abre la cámara directamente. */
export function Marcador({ codigo, siguiente }: { codigo: string; siguiente: "Entrada" | "Salida" }) {
  const [r, enviar, enviando] = useActionState<Resultado, FormData>(marcar, null);
  const [vista, setVista] = useState<string | null>(null);
  return (
    <form action={enviar} className="stack">
      <input type="hidden" name="s" value={codigo} />
      <label className={`cam${vista ? " done" : ""}`} style={vista ? { backgroundImage: `url(${vista})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}>
        <input type="file" name="foto" accept="image/jpeg,image/png" capture="user" required style={{ position: "absolute", opacity: 0, inset: 0, cursor: "pointer" }}
          onChange={(e) => { const f = e.target.files?.[0]; setVista(f ? URL.createObjectURL(f) : null); }} aria-label="Tomar foto" />
        <span>{vista ? "Foto lista · toca para repetir" : "Toca aquí para tomarte una foto"}</span>
      </label>
      {r?.error && <div className="err" role="alert">{r.error}</div>}
      {r?.ok && <div className="ok" role="status">{r.ok}</div>}
      <button className="btn pri" style={{ minHeight: 52, fontSize: 17, justifyContent: "center" }} disabled={enviando || !vista}>{enviando ? "Registrando…" : `Marcar ${siguiente.toLowerCase()}`}</button>
    </form>
  );
}
