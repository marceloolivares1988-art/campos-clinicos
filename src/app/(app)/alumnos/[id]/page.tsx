import Link from "next/link";
import { exigir } from "@/lib/auth";
import { Ficha } from "@/components/Ficha";

export default async function FichaAlumno({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await exigir("alumnos");
  return (<><div className="btns" style={{ marginBottom: 12 }}><Link className="btn sm" href="/alumnos">← Alumnos</Link></div><Ficha ctx={ctx} alumnoId={id} /></>);
}
