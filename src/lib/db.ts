import { PrismaClient, Prisma } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Cliente con el rol de la aplicación (cc_app). Ese rol no es dueño de las
 * tablas, así que Row Level Security siempre se aplica.
 *
 * Las tablas de plataforma (Prestador, Usuario, Sesion, Membresia) se leen con
 * este cliente directamente. Las tablas de un prestador solo se pueden leer o
 * escribir dentro de `conPrestador`.
 */
export const prisma = g.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.prisma = prisma;

export type Tx = Prisma.TransactionClient;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ejecuta `fn` en una transacción donde la base de datos solo deja ver y
 * modificar filas del prestador indicado. Fuera de esta función, las tablas de
 * un prestador no devuelven nada.
 */
export async function conPrestador<T>(prestadorId: string, fn: (tx: Tx) => Promise<T>, timeout = 10_000): Promise<T> {
  if (!UUID.test(prestadorId)) throw new Error("prestadorId inválido");
  return prisma.$transaction(async (tx) => {
    // `true` = solo para esta transacción; se borra al terminar.
    await tx.$executeRaw`SELECT set_config('app.prestador_id', ${prestadorId}, true)`;
    return fn(tx);
  }, { timeout, maxWait: 10_000 });
}

/** Registra un evento de auditoría (base de la línea de tiempo del alumno). */
export async function auditar(
  tx: Tx,
  e: { prestadorId: string; entidad: string; entidadId: string; accion: string; usuarioId?: string; antes?: unknown; despues?: unknown },
) {
  await tx.eventoAuditoria.create({
    data: {
      prestadorId: e.prestadorId,
      entidad: e.entidad,
      entidadId: e.entidadId,
      accion: e.accion,
      usuarioId: e.usuarioId,
      antes: e.antes === undefined ? undefined : (e.antes as Prisma.InputJsonValue),
      despues: e.despues === undefined ? undefined : (e.despues as Prisma.InputJsonValue),
    },
  });
}
