import { redirect } from "next/navigation";
import { contexto } from "@/lib/auth";
import { inicioDe } from "@/lib/permisos";

export default async function Raiz() {
  const ctx = await contexto();
  redirect(`/${inicioDe(ctx.rol)}`);
}
