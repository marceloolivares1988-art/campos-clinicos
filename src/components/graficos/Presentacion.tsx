"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type Lamina = { marca: string; h: string; f?: string; cuerpo: (W: number, H: number) => React.ReactNode };

/** Presentación a pantalla completa: flechas o botones para avanzar; Esc para salir; imprimir para PDF. */
export function Presentacion({ laminas, inicio = 0, onCerrar }: { laminas: Lamina[]; inicio?: number; onCerrar: () => void }) {
  const [i, setI] = useState(inicio);
  const [imprimir, setImprimir] = useState(false);
  const [tam, setTam] = useState({ W: 900, H: 400 });
  const caja = useRef<HTMLDivElement>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const n = laminas.length;
  const ir = useCallback((k: number) => setI((x) => Math.min(n - 1, Math.max(0, x + k))), [n]);
  const cerrar = useCallback(() => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); onCerrar(); }, [onCerrar]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    raiz.current?.requestFullscreen?.().catch(() => {});
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") cerrar();
      else if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); ir(1); }
      else if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); ir(-1); }
    };
    addEventListener("keydown", tecla);
    return () => { removeEventListener("keydown", tecla); document.body.style.overflow = ""; };
  }, [cerrar, ir]);

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => setTam({ W: el.clientWidth, H: Math.max(260, Math.min(560, el.clientHeight - 40)) });
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    medir();
    return () => ro.disconnect();
  }, [i]);

  useEffect(() => {
    if (!imprimir) return;
    const fin = () => setImprimir(false);
    addEventListener("afterprint", fin);
    const t = setTimeout(() => print(), 300);
    return () => { clearTimeout(t); removeEventListener("afterprint", fin); };
  }, [imprimir]);

  const hoy = new Date().toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" });
  const l = laminas[i];
  if (!l) return null;
  return createPortal(
    <div id="pres" ref={raiz} role="dialog" aria-modal="true" aria-label="Presentación" className={imprimir ? "imprimiendo" : ""}>
      <div className="ps-top">
        <span className="ps-brand"><img src="/logo-icono.png" alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />{l.marca}</span>
        <span className="ps-ctl">
          <button className="ps-b" onClick={() => setImprimir(true)} title="Imprimir o guardar como PDF">⬇ Guardar PDF</button>
          <button className="ps-b" onClick={cerrar} aria-label="Cerrar presentación">✕ Salir</button>
        </span>
      </div>
      <div className="ps-slide">
        <div className="ps-h">{l.h}</div>
        {l.f && <div className="ps-f">{l.f}</div>}
        <div className="ps-c" ref={caja}>{l.cuerpo(tam.W, tam.H)}</div>
      </div>
      <div className="ps-bot">
        <button className="ps-b" onClick={() => ir(-1)} disabled={i === 0} aria-label="Anterior">◀ Anterior</button>
        <span>{i + 1} / {n} · {hoy}</span>
        <button className="ps-b" onClick={() => ir(1)} disabled={i >= n - 1} aria-label="Siguiente">Siguiente ▶</button>
      </div>
      {imprimir && (
        <div className="ps-print">
          {laminas.map((x, k) => (
            <section key={k} className="ps-pag">
              <div className="ps-top"><span className="ps-brand">{x.marca}</span><span>{k + 1} / {n} · {hoy}</span></div>
              <div className="ps-h">{x.h}</div>
              {x.f && <div className="ps-f">{x.f}</div>}
              <div className="ps-c">{x.cuerpo(900, 340)}</div>
            </section>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}
