import Link from "next/link";
import { exigir } from "@/lib/auth";
import { Ficha } from "@/components/Ficha";

export default async function FichaPortal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await exigir("portal-alumnos");
  return (<><div className="btns" style={{ marginBottom: 12 }}><Link className="btn sm" href="/portal-alumnos">← Mis alumnos</Link></div><Ficha ctx={ctx} alumnoId={id} /></>);
}
