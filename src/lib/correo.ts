import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

/**
 * Envío de correos. Se configura con dos variables:
 *   SMTP_URL   ej. smtps://usuario:clave@smtp.proveedor.cl:465
 *   MAIL_FROM  ej. "Campos Clínicos · CleverSalud <no-responder@clinica.cl>"
 * Sin SMTP_URL no se envía nada: el correo queda registrado como "sin servicio de correo".
 */
export const hayServicioCorreo = () => !!process.env.SMTP_URL;
export const remitente = () => process.env.MAIL_FROM ?? "Campos Clínicos <no-responder@camposclinicos.cl>";
export const urlApp = (ruta = "/") => `${(process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "")}${ruta}`;

export type EstadoEnvio = "enviado" | "sin_servicio" | "sin_destinatario" | "error";
export type Adjunto = { filename: string; content: Buffer; contentType?: string };

let transporte: Transporter | null = null;

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Reemplaza {variable} por su valor. Las variables desconocidas quedan como están. */
export const rellenar = (t: string, v: Record<string, string>) => t.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m));

/** Arma el correo (HTML y texto) con el mismo formato que la vista previa de la pantalla de alertas. */
export function armarCorreo(o: { prestador: string; asunto: string; cuerpo: string; boton?: string; ruta?: string; vars?: Record<string, string> }) {
  const v = o.vars ?? {};
  const asunto = rellenar(o.asunto, v);
  const parrafos = o.cuerpo.split(/\n\s*\n/).map((p) => rellenar(p.trim(), v)).filter(Boolean);
  const enlace = o.ruta ? urlApp(o.ruta) : null;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f6f9;font-family:Arial,Helvetica,sans-serif;color:#141c2b">
<div style="max-width:560px;margin:0 auto;padding:24px">
<p style="color:#5b6675;font-size:13px;margin:0 0 10px">${esc(o.prestador)}</p>
<div style="background:#fff;border:1px solid #e3e8ef;border-radius:12px;padding:22px">
${parrafos.map((p) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.5">${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}
${enlace && o.boton ? `<p style="margin:18px 0 0"><a href="${esc(enlace)}" style="display:inline-block;background:#1d6ff2;color:#fff;text-decoration:none;border-radius:8px;padding:10px 18px;font-size:15px">${esc(o.boton)}</a></p>` : ""}
</div>
<p style="color:#5b6675;font-size:12px;margin:12px 0 0">Aviso automático del módulo Campos Clínicos. No respondas este correo.</p>
</div></body></html>`;
  const texto = `${parrafos.join("\n\n")}${enlace && o.boton ? `\n\n${o.boton}: ${enlace}` : ""}\n\n--\nAviso automático del módulo Campos Clínicos. No respondas este correo.`;
  return { asunto, html, texto };
}

export async function enviarCorreo(o: { para: string[]; asunto: string; html: string; texto: string; adjuntos?: Adjunto[] }): Promise<{ estado: EstadoEnvio; detalle?: string }> {
  const para = [...new Set(o.para.map((x) => x.trim().toLowerCase()).filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)))];
  if (!para.length) return { estado: "sin_destinatario", detalle: "No hay correos de destino." };
  if (!hayServicioCorreo()) return { estado: "sin_servicio", detalle: "No hay servicio de correo configurado (SMTP_URL)." };
  try {
    transporte ??= nodemailer.createTransport(process.env.SMTP_URL!);
    // Cada destinatario recibe su copia sin ver a los demás.
    await transporte.sendMail({ from: remitente(), to: remitente(), bcc: para, subject: o.asunto, html: o.html, text: o.texto, attachments: o.adjuntos });
    return { estado: "enviado" };
  } catch (e) {
    return { estado: "error", detalle: e instanceof Error ? e.message.slice(0, 300) : "Error al enviar." };
  }
}
