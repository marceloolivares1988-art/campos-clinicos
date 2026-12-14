import { notFound } from "next/navigation";
import { exigir } from "@/lib/auth";
import { MODULOS, type Modulo } from "@/lib/permisos";
import { Cabecera } from "@/components/Cabecera";

// Módulos que aún no se construyen: muestran en qué fase llegan.
export default async function Modulo({ params }: { params: Promise<{ modulo: string }> }) {
  const { modulo } = await params;
  if (!(modulo in MODULOS)) notFound();
  const m = modulo as Modulo;
  const ctx = await exigir(m);
  const info = MODULOS[m];
  return (
    <>
      <Cabecera icono={info.icono} titulo={info.titulo} bajada={ctx.prestador.nombre} />
      <div className="soon"><b>Se construye en la fase {info.fase}</b>Esta pantalla ya está diseñada en el prototipo y se programa en esa etapa.</div>
    </>
  );
}
