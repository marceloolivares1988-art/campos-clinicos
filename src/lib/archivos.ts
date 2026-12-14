import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Almacenamiento de documentos. Por ahora en disco (STORAGE_DIR); en producción
 * se cambia por un bucket (S3 o similar) sin tocar el resto del código.
 * Cada archivo queda bajo la carpeta de su prestador.
 */
const RAIZ = path.resolve(process.env.STORAGE_DIR ?? "almacenamiento");
const TIPOS: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
export const MAX_BYTES = 10 * 1024 * 1024;

export function validarFoto(f: File | null): string | null {
  if (!f || f.size === 0) return "Falta la foto.";
  if (!["image/jpeg", "image/png"].includes(f.type)) return "La foto debe ser JPG o PNG.";
  if (f.size > MAX_BYTES) return "La foto pesa más de 10 MB.";
  return null;
}

export function validarArchivo(f: File | null): string | null {
  if (!f || f.size === 0) return "Elige un archivo.";
  if (!TIPOS[f.type]) return "El archivo debe ser PDF, JPG o PNG.";
  if (f.size > MAX_BYTES) return "El archivo pesa más de 10 MB.";
  return null;
}

export async function guardarArchivo(prestadorId: string, f: File): Promise<string> {
  const clave = `${prestadorId}/${randomUUID()}.${TIPOS[f.type]}`;
  const destino = path.join(RAIZ, clave);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, Buffer.from(await f.arrayBuffer()));
  return clave;
}

/** Guarda un archivo generado por el sistema (por ejemplo, un PDF). */
export async function guardarBytes(prestadorId: string, datos: Buffer, ext: "pdf" | "jpg" | "png"): Promise<string> {
  const clave = `${prestadorId}/${randomUUID()}.${ext}`;
  const destino = path.join(RAIZ, clave);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, datos);
  return clave;
}

export async function leerArchivo(prestadorId: string, clave: string) {
  // La clave siempre debe estar bajo la carpeta del prestador.
  if (!clave.startsWith(`${prestadorId}/`) || clave.includes("..")) throw new Error("Archivo fuera del prestador");
  const ext = clave.split(".").pop()!;
  const tipo = Object.entries(TIPOS).find(([, e]) => e === ext)?.[0] ?? "application/octet-stream";
  return { datos: await readFile(path.join(RAIZ, clave)), tipo };
}
