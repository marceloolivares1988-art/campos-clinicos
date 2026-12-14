import Link from "next/link";
import { exigirAdminRanvi } from "@/lib/auth";
import { salir } from "../acciones";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await exigirAdminRanvi();
  return (
    <>
      <div className="top">
        <b>Admin Ranvi</b>
        <Link href="/admin" className="on">Prestadores</Link>
        {u.membresias.length > 0 && <Link href="/">Ir a mi prestador</Link>}
        <small>{u.nombre}</small>
        <form action={salir}><button className="btn sm">Cerrar sesión</button></form>
      </div>
      <main style={{ margin: "0 auto" }}>{children}</main>
    </>
  );
}
