import Link from "next/link";
import type { EstadoPractica, Prisma } from "@prisma/client";
import { exigir } from "@/lib/auth";
import { conPrestador } from "@/lib/db";
import { ESTADO_PRACTICA, fecha } from "@/lib/formato";
import { Cabecera } from "@/components/Cabecera";

const ESTADOS = Object.keys(ESTADO_PRACTICA) as EstadoPractica[];

export default async function Alumnos({ searchParams }: { searchParams: Promise<{ estado?: string; q?: string }> }) {
  const ctx = await exigir("alumnos");
  const sp = await searchParams;
  const estado = ESTADOS.includes(sp.estado as EstadoPractica) ? (sp.estado as EstadoPractica) : undefined;
  const q = (sp.q ?? "").trim();
  // Jefe y servicio de destino ven solo los alumnos que rotan por su servicio.
  const base: Prisma.PracticaWhereInput = ctx.rol === "JEFE_SERVICIO" || ctx.rol === "SERVICIO_DESTINO" ? { servicios: { has: ctx.servicioId ?? "-" } } : {};
  const { filas, conteo, servicios } = await conPrestador(ctx.prestador.id, async (tx) => ({
    filas: await tx.practica.findMany({
      where: { ...base, estado, ...(q ? { alumno: { OR: [{ nombre: { contains: q, mode: "insensitive" } }, { rut: { contains: q } }] } } : {}) },
      include: { alumno: { include: { institucion: true } } },
      orderBy: { alumno: { nombre: "asc" } },
      take: 300,
    }),
    conteo: await tx.practica.groupBy({ by: ["estado"], where: base, _count: true }),
    servicios: new Map((await tx.servicio.findMany()).map((s) => [s.id, s.nombre])),
  }));
  const total = conteo.reduce((a, c) => a + c._count, 0);
  const n = (e: EstadoPractica) => conteo.find((c) => c.estado === e)?._count ?? 0;
  const url = (e?: string) => `/alumnos?${new URLSearchParams({ ...(e ? { estado: e } : {}), ...(q ? { q } : {}) })}`;
  return (
    <>
      <Cabecera icono="users" titulo="Alumnos en práctica" bajada={ctx.rol === "SERVICIO_DESTINO" || ctx.rol === "JEFE_SERVICIO" ? `Alumnos que rotan por ${servicios.get(ctx.servicioId ?? "") ?? "tu servicio"}` : ctx.prestador.nombre} />
      <div className="chips" style={{ marginBottom: 12 }}>
        <Link className={`chk${!estado ? " on" : ""}`} href={url()}>Todos · {total}</Link>
        {ESTADOS.map((e) => <Link key={e} className={`chk${estado === e ? " on" : ""}`} href={url(e)}>{ESTADO_PRACTICA[e][0]} · {n(e)}</Link>)}
      </div>
      <form className="tools">
        {estado && <input type="hidden" name="estado" value={estado} />}
        <input type="search" name="q" defaultValue={q} placeholder="Buscar por nombre o RUT" aria-label="Buscar alumno" />
        <button className="btn">Buscar</button>
        <span className="note">{filas.length} alumnos</span>
      </form>
      <div className="tw">
        <table>
          <thead><tr><th>Alumno</th><th>Carrera · nivel</th><th>Institución</th><th>Servicio</th><th>Período</th><th>Estado</th></tr></thead>
          <tbody>
            {filas.length === 0 && <tr><td colSpan={6} className="empty" style={{ padding: 30 }}>No hay alumnos con ese filtro.</td></tr>}
            {filas.map((p) => (
              <tr key={p.id}>
                <td><Link href={`/alumnos/${p.alumno.id}`} style={{ fontWeight: 500, color: "inherit" }}>{p.alumno.nombre}</Link><span className="sm2">{p.alumno.rut}</span></td>
                <td>{p.alumno.carrera}<span className="sm2">{p.alumno.nivel}</span></td>
                <td>{p.alumno.institucion.nombre}</td>
                <td>{p.servicios.map((s) => servicios.get(s)).join(", ")}</td>
                <td style={{ whiteSpace: "nowrap" }}>{fecha(p.inicio)} al {fecha(p.termino)}</td>
                <td><span className={`pill ${ESTADO_PRACTICA[p.estado][1]}`}>{ESTADO_PRACTICA[p.estado][0]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
