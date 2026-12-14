"use server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { exigir } from "@/lib/auth";
import { auditar, conPrestador } from "@/lib/db";
import { guardarArchivo, validarFoto } from "@/lib/archivos";
import { diaChile, horaChile, rangoDia } from "@/lib/asistencia";
import type { Resultado } from "@/components/FormAccion";

/** Flujo B, pasos 1 y 2: el alumno escanea el QR del servicio y marca entrada o salida con foto. */
export async function marcar(_: Resultado, fd: FormData): Promise<Resultado> {
  const ctx = await exigir("marcar");
  const codigo = String(fd.get("s") ?? "");
  const foto = fd.get("foto") as File | null;
  const err = validarFoto(foto);
  if (err) return { error: err };
  const dispositivo = ((await headers()).get("user-agent") ?? "").slice(0, 250);

  const r = await conPrestador(ctx.prestador.id, async (tx) => {
    const sv = await tx.servicio.findFirst({ where: { codigoQr: codigo } });
    if (!sv) return { error: "Este código QR no es válido. Escanea el que está en tu servicio." };
    const p = await tx.practica.findFirst({ where: { alumnoId: ctx.alumnoId ?? "-", servicios: { has: sv.id }, estado: { in: ["HABILITADO", "EN_PRACTICA"] } } });
    if (!p) return { error: `No tienes una práctica habilitada en ${sv.nombre}. Si ya subiste tus documentos, espera a que los aprueben.` };
    const ahora = new Date(), hoy = diaChile(ahora);
    if (hoy < p.inicio.toISOString().slice(0, 10) || hoy > p.termino.toISOString().slice(0, 10)) return { error: "Hoy está fuera de las fechas de tu práctica." };
    const deHoy = (await tx.asistencia.findMany({ where: { practicaId: p.id, servicioId: sv.id, fechaHora: rangoDia(hoy) }, orderBy: { fechaHora: "asc" } })).filter((a) => diaChile(a.fechaHora) === hoy);
    const ultima = deHoy.at(-1);
    if (ultima && +ahora - +ultima.fechaHora < 60_000) return { error: "Ya marcaste hace menos de un minuto." };
    const tipo = ultima?.tipo === "ENTRADA" ? "SALIDA" : "ENTRADA";
    const archivo = await guardarArchivo(ctx.prestador.id, foto!);
    const a = await tx.asistencia.create({ data: { prestadorId: ctx.prestador.id, practicaId: p.id, servicioId: sv.id, tipo, fechaHora: ahora, foto: archivo, dispositivo } });
    if (p.estado === "HABILITADO") await tx.practica.update({ where: { id: p.id }, data: { estado: "EN_PRACTICA" } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "asistencia", entidadId: a.id, accion: tipo === "ENTRADA" ? "entrada" : "salida", usuarioId: ctx.usuario.id, despues: { practicaId: p.id, servicio: sv.nombre } });
    if (p.estado === "HABILITADO") await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "practica", entidadId: p.id, accion: "cambio_estado", usuarioId: ctx.usuario.id, antes: { estado: "HABILITADO" }, despues: { estado: "EN_PRACTICA" } });
    return { ok: `${tipo === "ENTRADA" ? "Entrada" : "Salida"} registrada a las ${horaChile(ahora)} en ${sv.nombre}. Tu jefe de servicio la validará.` };
  });
  revalidatePath("/marcar");
  return r;
}
