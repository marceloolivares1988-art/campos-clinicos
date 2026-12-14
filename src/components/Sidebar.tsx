"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Icono } from "./Icono";
import { MODULOS, type Modulo } from "@/lib/permisos";

type Opcion = { id: string; etiqueta: string };

export function Sidebar(props: {
  menu: Modulo[];
  prestador: string;
  esPortal: boolean;
  opciones: Opcion[];
  actual: string;
  usuario: string;
  rol: string;
  esAdminRanvi: boolean;
  cambiar: (fd: FormData) => Promise<void>;
  salir: () => Promise<void>;
}) {
  const path = usePathname();
  const form = useRef<HTMLFormElement>(null);
  return (
    <aside>
      <div className="logo"><img className="lg" src="/logo.png" alt="CleverSalud" /></div>
      <div className="sect">COORDINACIÓN DOCENTE Y<br />CAMPOS CLÍNICOS</div>
      <form ref={form} action={props.cambiar} className="tsel">
        <span>{props.esPortal ? "Convenio con" : "Prestador"}</span>
        <b>{props.prestador}{props.opciones.length > 1 ? " ▾" : ""}</b>
        {props.opciones.length > 1 && (
          <select name="m" aria-label="Cambiar prestador o rol" defaultValue={props.actual} onChange={() => form.current?.requestSubmit()}>
            {props.opciones.map((o) => <option key={o.id} value={o.id}>{o.etiqueta}</option>)}
          </select>
        )}
      </form>
      <nav>
        {props.menu.map((m) => {
          const href = `/${m}`;
          const on = path === href || path.startsWith(href + "/");
          return (
            <Link key={m} href={href} className={`nav${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
              <Icono n={MODULOS[m].icono} /><span>{MODULOS[m].titulo}</span>
            </Link>
          );
        })}
      </nav>
      <div className="side-foot">
        {props.esAdminRanvi && <Link className="nav" href="/admin"><Icono n="shield" /><span>Admin Ranvi</span></Link>}
        <div className="user">
          <div><b>{props.usuario}</b><small>{props.rol}</small></div>
        </div>
        <Link href="/clave" className="sm2" style={{ display: "block", margin: "0 0 8px" }}>Cambiar mi clave</Link>
        <form action={props.salir}><button className="btn sm" style={{ width: "100%" }}>Cerrar sesión</button></form>
      </div>
    </aside>
  );
}
