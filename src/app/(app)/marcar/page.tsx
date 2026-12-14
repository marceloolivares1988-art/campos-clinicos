import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { diaChile, horaChile, rangoDia } from "@/lib/asistencia";
import { ESTADO_PRACTICA } from "@/lib/formato";
import { Marcador } from "./Marcador";

export default async function Marcar({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const ctx = await exigir("marcar");
  const { s } = await searchParams;
  const hoy = diaChile(new Date());
  const d = await conPrestador(ctx.prestador.id, async (tx) => {
    const p = await tx.practica.findFirst({ where: { alumnoId: ctx.alumnoId ?? "-" }, orderBy: { inicio: "desc" }, include: { alumno: true } });
    const sv = s ? await tx.servicio.findFirst({ where: { codigoQr: s } }) : null;
    const marcas = p ? (await tx.asistencia.findMany({ where: { practicaId: p.id, fechaHora: rangoDia(hoy) }, include: { servicio: true }, orderBy: { fechaHora: "asc" } })).filter((a) => diaChile(a.fechaHora) === hoy) : [];
    return { p, sv, marcas };
  });
  const enSv = d.sv ? d.marcas.filter((m) => m.servicioId === d.sv!.id) : [];
  const siguiente = enSv.at(-1)?.tipo === "ENTRADA" ? "Salida" : "Entrada";
  return (
    <div className="phone" style={{ border: 0, minHeight: 0, padding: 0, background: "none" }}>
      <h1 style={{ fontSize: 24 }}>Hola, {ctx.usuario.nombre.split(" ")[0]}</h1>
      <p className="lead" style={{ marginBottom: 16 }}>{ctx.prestador.nombre}</p>
      {!d.p ? <div className="warn">No tienes una práctica registrada.</div>
        : !["HABILITADO", "EN_PRACTICA"].includes(d.p.estado) ? <div className="warn">Tu práctica está en estado <b>{ESTADO_PRACTICA[d.p.estado][0]}</b>. Podrás marcar cuando todos tus documentos estén aprobados.</div>
        : !s ? <div className="info"><b>Escanea el código QR</b> que está en la entrada de tu servicio con la cámara del teléfono. Se abrirá esta página lista para marcar.</div>
        : !d.sv ? <div className="err">Este código QR no es válido. Escanea el que está en tu servicio.</div>
        : (
          <div className="card">
            <h2 style={{ marginBottom: 4 }}>{d.sv.nombre}</h2>
            <p className="lead" style={{ marginTop: 0, marginBottom: 12 }}>Marca de {siguiente.toLowerCase()} · {new Date().toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Santiago" })}</p>
            <Marcador codigo={s} siguiente={siguiente} />
          </div>
        )}
      {d.marcas.length > 0 && (
        <div className="card">
          <h2>Hoy</h2>
          {d.marcas.map((m) => <div key={m.id} className="item"><span>{m.tipo === "ENTRADA" ? "Entrada" : "Salida"} · {m.servicio.nombre}</span><span><b>{horaChile(m.fechaHora)}</b> <span className={`pill ${m.estado === "VALIDADO" ? "p-green" : m.estado === "RECHAZADO" ? "p-red" : "p-amber"}`}>{m.estado === "VALIDADO" ? "Validada" : m.estado === "RECHAZADO" ? "Rechazada" : "Por validar"}</span></span></div>)}
        </div>
      )}
    </div>
  );
}
