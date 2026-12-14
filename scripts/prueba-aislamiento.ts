// Prueba que un prestador no puede ver ni tocar datos de otro, aunque el código lo intente.
// Corre contra la base configurada en DATABASE_URL (rol cc_app), con los datos de ejemplo.
import { PrismaClient, type Prisma } from "@prisma/client";

const prisma = new PrismaClient();
let fallas = 0;
const ok = (c: boolean, msg: string) => { console.log(`${c ? "✔" : "✘"} ${msg}`); if (!c) fallas++; };
const en = <T,>(id: string, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> =>
  prisma.$transaction(async (tx) => { await tx.$executeRaw`SELECT set_config('app.prestador_id', ${id}, true)`; return fn(tx); });

async function main() {
  const [a, b] = await prisma.prestador.findMany({ where: { slug: { in: ["miradorpenuelas", "rancagua"] } }, orderBy: { slug: "asc" } });
  // a = miradorpenuelas, b = rancagua

  ok((await prisma.alumno.count()) === 0, "Sin prestador fijado, la tabla de alumnos no devuelve nada");

  const nA = await en(a.id, (tx) => tx.alumno.count());
  const nB = await en(b.id, (tx) => tx.alumno.count());
  ok(nA > 0 && nB > 0 && nA !== nB, `Cada prestador ve solo sus alumnos (${a.slug}: ${nA}, ${b.slug}: ${nB})`);

  const alumnoB = await en(b.id, (tx) => tx.alumno.findFirstOrThrow());
  ok((await en(a.id, (tx) => tx.alumno.findUnique({ where: { id: alumnoB.id } }))) === null, "Buscar por id un alumno de otro prestador no lo encuentra");

  const todos = await en(a.id, (tx) => tx.alumno.findMany({ where: { prestadorId: b.id } }));
  ok(todos.length === 0, "Filtrar explícitamente por el otro prestador tampoco devuelve nada");

  const upd = await en(a.id, (tx) => tx.alumno.updateMany({ where: { id: alumnoB.id }, data: { nombre: "HACKEADO" } }));
  ok(upd.count === 0, "No se puede modificar un alumno de otro prestador");

  const idsB = (await en(b.id, (tx) => tx.institucionEducacional.findMany({ select: { id: true } }))).map((x) => x.id);
  const del = await en(a.id, (tx) => tx.institucionEducacional.deleteMany({ where: { id: { in: idsB } } }));
  ok(del.count === 0, "No se puede borrar una institución de otro prestador");
}

async function escritura() {
  const [a, b] = await prisma.prestador.findMany({ where: { slug: { in: ["miradorpenuelas", "rancagua"] } }, orderBy: { slug: "asc" } });
  const instB = await en(b.id, (tx) => tx.institucionEducacional.findFirstOrThrow());
  let bloqueado = false;
  try {
    await en(a.id, (tx) => tx.alumno.create({ data: { prestadorId: b.id, institucionId: instB.id, rut: "1-9", nombre: "Intruso", carrera: "X", nivel: "X" } }));
  } catch { bloqueado = true; }
  ok(bloqueado, "No se puede crear un registro a nombre de otro prestador");

  let auditoriaFija = false;
  try { await en(a.id, (tx) => tx.eventoAuditoria.deleteMany({})); } catch { auditoriaFija = true; }
  ok(auditoriaFija, "La auditoría no se puede borrar");

  const inst = await en(a.id, (tx) => tx.institucionEducacional.findFirstOrThrow());
  const u = await prisma.usuario.findFirstOrThrow();
  let cierreFijo = false;
  try {
    await en(a.id, async (tx) => {
      const c = await tx.cierreAsistencia.create({ data: { prestadorId: a.id, institucionId: inst.id, mes: "1999-01", alumnos: 1, diasValidados: 1, horasValidadas: 9, cerradoPorId: u.id } });
      await tx.cierreAsistencia.update({ where: { id: c.id }, data: { diasValidados: 99 } });
    });
  } catch { cierreFijo = true; }
  ok(cierreFijo, "Un mes de asistencia cerrado no se puede modificar");

  // Fase 4: alertas, historial y paneles también quedan aislados.
  const reglasB = await en(b.id, (tx) => tx.alertaRegla.count());
  const reglasDesdeA = await en(a.id, (tx) => tx.alertaRegla.count({ where: { prestadorId: b.id } }));
  ok(reglasDesdeA === 0, `Las alertas de otro prestador no se ven (${b.slug} tiene ${reglasB})`);
  const panelDesdeA = await en(a.id, (tx) => tx.panelGrafico.count({ where: { prestadorId: b.id } }));
  ok(panelDesdeA === 0, "Los paneles de gráficos de otro prestador no se ven");
  let historialFijo = false;
  try { await en(a.id, (tx) => tx.alertaEnvio.deleteMany({})); } catch { historialFijo = true; }
  ok(historialFijo, "El historial de alertas no se puede borrar");
}

(async () => {
  await main();
  await escritura();
  console.log(fallas ? `\n${fallas} prueba(s) fallaron` : "\nTodas las pruebas de aislamiento pasaron");
  await prisma.$disconnect();
  process.exit(fallas ? 1 : 0);
})();
