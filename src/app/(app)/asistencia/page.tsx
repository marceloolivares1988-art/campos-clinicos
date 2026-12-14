import Link from "next/link";
import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { diaChile, horaChile, jornadas, rangoDia } from "@/lib/asistencia";
import { Cabecera } from "@/components/Cabecera";
import { Tabla, type Fila } from "./Tabla";

export default async function Asistencia({ searchParams }: { searchParams: Promise<{ dia?: string; ver?: string }> }) {
  const ctx = await exigir("asistencia");
  const sp = await searchParams;
  const hoy = diaChile(new Date());
  const soloPend = sp.ver !== "dia";
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(sp.dia ?? "") ? sp.dia! : hoy;
  const filtroSv = ctx.rol === "JEFE_SERVICIO" ? { servicioId: ctx.servicioId ?? "-" } : {};
  const d = await conPrestador(ctx.prestador.id, async (tx) => {
    // Pendientes: todas las jornadas con alguna marca sin validar. Por día: todas las de ese día.
    const base = soloPend
      ? await tx.asistencia.findMany({ where: { ...filtroSv, estado: "PENDIENTE" }, select: { practicaId: true, fechaHora: true } })
      : [];
    const where = soloPend
      ? { ...filtroSv, OR: base.length ? base.map((b) => ({ practicaId: b.practicaId, fechaHora: rangoDia(diaChile(b.fechaHora)) })) : [{ id: "00000000-0000-0000-0000-000000000000" }] }
      : { ...filtroSv, fechaHora: rangoDia(dia) };
    const marcas = await tx.asistencia.findMany({ where, include: { practica: { include: { alumno: true } }, servicio: true } });
    return { marcas, total: base.length };
  });
  const porId = new Map(d.marcas.map((m) => [m.id, m]));
  const js = jornadas(d.marcas).filter((j) => soloPend ? [j.entrada, j.salida].some((m) => m?.estado === "PENDIENTE") : j.dia === dia);
  const marca = (m?: (typeof d.marcas)[number] | undefined) => m && { id: m.id, hora: horaChile(m.fechaHora), estado: m.estado, motivo: m.motivoRechazo };
  const filas: Fila[] = js.map((j) => {
    const m = porId.get((j.entrada ?? j.salida)!.id)!;
    return { clave: `${j.practicaId}|${j.servicioId}|${j.dia}`, alumno: m.practica.alumno.nombre, detalle: `${m.practica.alumno.carrera} · ${m.practica.alumno.nivel}`, servicio: m.servicio.nombre, dia: j.dia, entrada: marca(j.entrada && porId.get(j.entrada.id)), salida: marca(j.salida && porId.get(j.salida.id)) };
  });
  const puede = ctx.rol === "JEFE_SERVICIO" || ctx.rol === "CALIDAD";
  return (
    <>
      <Cabecera icono="cal" titulo="Validación de asistencia" bajada={puede ? "Revisa la foto de cada marca y valida las que correspondan. Lo validado es la base del pago del convenio." : ctx.prestador.nombre}>
        {ctx.rol === "CALIDAD" && <Link className="btn" href="/asistencia/qr">Códigos QR</Link>}
      </Cabecera>
      <form className="tools">
        <Link className={`chk${soloPend ? " on" : ""}`} href="/asistencia">Pendientes · {d.total}</Link>
        <input type="hidden" name="ver" value="dia" />
        <label className={`chk${!soloPend ? " on" : ""}`}>Día <input type="date" name="dia" defaultValue={dia} max={hoy} style={{ border: 0, background: "none" }} /></label>
        <button className="btn sm">Ver día</button>
      </form>
      <Tabla filas={filas} puedeValidar={puede} />
    </>
  );
}
