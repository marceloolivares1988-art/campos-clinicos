import { exigir } from "@/lib/auth";
import { Ficha } from "@/components/Ficha";

export default async function MiFicha() {
  const ctx = await exigir("mi-ficha");
  if (!ctx.alumnoId) return <div className="soon"><b>Tu cuenta no está asociada a una ficha</b>Pide a tu institución que revise tu inscripción.</div>;
  return <Ficha ctx={ctx} alumnoId={ctx.alumnoId} />;
}
