import { headers } from "next/headers";
import QRCode from "qrcode";
import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { Cabecera } from "@/components/Cabecera";
import { renovarQr } from "../acciones";

/** Un QR fijo por servicio, para imprimir y pegar en la entrada. Si se filtra, Calidad lo renueva. */
export default async function Qr() {
  const ctx = await exigir("cupos");
  const h = await headers();
  const base = process.env.APP_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const svs = await conPrestador(ctx.prestador.id, (tx) => tx.servicio.findMany({ orderBy: [{ esPuntoVerificacion: "desc" }, { nombre: "asc" }] }));
  const qrs = await Promise.all(svs.map((s) => QRCode.toDataURL(`${base}/marcar?s=${s.codigoQr}`, { margin: 1, width: 220 })));
  return (
    <>
      <Cabecera icono="qr" titulo="Códigos QR de asistencia" bajada="Imprime el de cada servicio y pégalo en su entrada. El alumno lo escanea con su teléfono para marcar." />
      <div className="tpls" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))" }}>
        {svs.map((s, i) => (
          <div key={s.id} className="card" style={{ textAlign: "center", margin: 0 }}>
            <img src={qrs[i]} alt={`QR de ${s.nombre}`} width={200} height={200} style={{ display: "block", margin: "0 auto" }} />
            <b style={{ display: "block", marginTop: 8 }}>{s.nombre}</b>
            <span className="sm2">{ctx.prestador.nombre}</span>
            <form action={renovarQr} style={{ marginTop: 10 }}><input type="hidden" name="id" value={s.id} /><button className="btn sm">Renovar código</button></form>
          </div>
        ))}
      </div>
    </>
  );
}
