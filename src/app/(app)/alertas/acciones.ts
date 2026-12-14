"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { exigir } from "@/lib/auth";
import { auditar, conPrestador, prisma } from "@/lib/db";
import { enviarPruebaAlerta, reglasDe } from "@/lib/alertas";
import { baseDe } from "@/lib/alertasBase";
import type { Resultado } from "@/components/FormAccion";

const Plantilla = z.object({
  clave: z.string(),
  destinos: z.array(z.enum(["CALIDAD", "DIRECCION", "JEFE_SERVICIO"])),
  copia: z.array(z.string().trim().toLowerCase().email("Uno de los correos en copia no es válido.")).max(20),
  asunto: z.string().trim().min(3, "Escribe el asunto.").max(200),
  cuerpo: z.string().trim().min(5, "Escribe el texto del correo.").max(4000),
  boton: z.string().trim().min(2, "Escribe el texto del botón.").max(60),
  cuando: z.string(),
});
export type Plantilla = z.infer<typeof Plantilla>;

export async function guardarPlantilla(datos: Plantilla): Promise<Resultado> {
  const ctx = await exigir("alertas");
  const d = Plantilla.safeParse(datos);
  if (!d.success) return { error: d.error.issues[0].message };
  const base = baseDe(d.data.clave);
  if (!base) return { error: "No se encontró la alerta." };
  if (!base.opciones.includes(d.data.cuando)) return { error: "Elige cuándo se envía." };
  if (!d.data.destinos.length && !d.data.copia.length) return { error: "Elige al menos un destinatario." };
  await conPrestador(ctx.prestador.id, async (tx) => {
    const r = (await reglasDe(tx, ctx.prestador.id)).find((x) => x.clave === d.data.clave)!;
    const { clave, ...cambios } = d.data;
    await tx.alertaRegla.update({ where: { id: r.id }, data: { ...cambios, editadaEn: new Date() } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "alerta", entidadId: r.id, accion: "editar", usuarioId: ctx.usuario.id, antes: { asunto: r.asunto, cuerpo: r.cuerpo, boton: r.boton, cuando: r.cuando, destinos: r.destinos, copia: r.copia }, despues: { clave, ...cambios } });
  });
  revalidatePath("/alertas");
  return { ok: "Plantilla guardada." };
}

export async function cambiarActiva(clave: string, activa: boolean): Promise<Resultado> {
  const ctx = await exigir("alertas");
  await conPrestador(ctx.prestador.id, async (tx) => {
    const r = (await reglasDe(tx, ctx.prestador.id)).find((x) => x.clave === clave);
    if (!r) return;
    await tx.alertaRegla.update({ where: { id: r.id }, data: { activa } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "alerta", entidadId: r.id, accion: activa ? "activar" : "apagar", usuarioId: ctx.usuario.id });
  });
  revalidatePath("/alertas");
  return { ok: activa ? "Alerta activada." : "Alerta apagada." };
}

export async function restablecerPlantilla(clave: string): Promise<Resultado> {
  const ctx = await exigir("alertas");
  const base = baseDe(clave);
  if (!base) return { error: "No se encontró la alerta." };
  await conPrestador(ctx.prestador.id, async (tx) => {
    const r = (await reglasDe(tx, ctx.prestador.id)).find((x) => x.clave === clave)!;
    await tx.alertaRegla.update({ where: { id: r.id }, data: { asunto: base.asunto, cuerpo: base.cuerpo, boton: base.boton, cuando: base.cuando, destinos: base.destinos, copia: [], editadaEn: null } });
    await auditar(tx, { prestadorId: ctx.prestador.id, entidad: "alerta", entidadId: r.id, accion: "restablecer", usuarioId: ctx.usuario.id });
  });
  revalidatePath("/alertas");
  return { ok: "Plantilla original restablecida." };
}

const ESTADO: Record<string, string> = {
  enviado: "Correo de prueba enviado a",
  sin_servicio: "No hay servicio de correo configurado todavía, así que no salió nada. Quedó registrado en el historial como prueba para",
  sin_destinatario: "Falta una casilla válida:",
  error: "El servidor de correo rechazó el envío a",
};

export async function enviarPrueba(clave: string, casilla: string): Promise<Resultado> {
  const ctx = await exigir("alertas");
  const c = z.string().trim().toLowerCase().email().safeParse(casilla);
  if (!c.success) return { error: "Escribe una casilla de prueba válida." };
  await prisma.prestador.update({ where: { id: ctx.prestador.id }, data: { correoPrueba: c.data } });
  const r = await enviarPruebaAlerta(ctx.prestador, clave, c.data);
  revalidatePath("/alertas");
  const msg = `${ESTADO[r.estado] ?? "Resultado:"} ${c.data}.${r.estado === "error" && r.detalle ? ` (${r.detalle})` : ""}`;
  return r.estado === "enviado" ? { ok: msg } : { error: msg };
}
