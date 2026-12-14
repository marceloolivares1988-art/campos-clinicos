// Datos de ejemplo: los 4 prestadores del prototipo, cada uno con datos distintos.
// Solo para desarrollo. Clave de todos los usuarios de ejemplo: demo1234
import { PrismaClient, EstadoPractica, Rol, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function conPrestador<T>(id: string, fn: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.prestador_id', ${id}, true)`;
    return fn(tx);
  }, { timeout: 60_000 });
}

let semilla = 7;
const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
const elegir = <T,>(a: T[]) => a[Math.floor(azar() * a.length)];

const NOMBRES = ["Camila", "Matías", "Sofía", "Benjamín", "Josefa", "Vicente", "Catalina", "Tomás", "Martina", "Felipe", "Antonia", "Joaquín", "Isidora", "Agustín", "Florencia", "Maximiliano", "Constanza", "Diego", "Javiera", "Ignacio"];
const APELLIDOS = ["Rojas", "Vera", "Castillo", "Salas", "Pino", "Toro", "Reyes", "Olguín", "Acuña", "Carrasco", "González", "Muñoz", "Fuentes", "Navarro", "Riquelme", "Paredes", "Cortés", "Lagos", "Vidal", "Silva"];
const ESTADOS: EstadoPractica[] = ["INSCRITO", "DOCUMENTACION_PENDIENTE", "EN_REVISION", "HABILITADO", "EN_PRACTICA", "EVALUADO", "RECHAZADO"];
const DP42 = ["Dirección o gerencia", "PQ (pabellón)", "Medicina", "Pediatría", "Obstetricia", "Urgencia"];

type Inst = [nombre: string, tipo: string, carreras: string[], inicio: string, termino: string];
type Def = { nombre: string; slug: string; tipo: string; estado: "ACTIVO" | "EN_IMPLEMENTACION"; dom: string; est: number[]; otros: string[]; inst: Inst[] };

const PRESTADORES: Def[] = [
  { nombre: "Clínica Mirador de Peñuelas · CleverSalud", slug: "miradorpenuelas", tipo: "Clínica", estado: "ACTIVO", dom: "penuelas", est: [9, 21, 14, 11, 72, 19, 2], otros: ["Cirugía", "UCI adulto", "Neonatología"],
    inst: [["Universidad de Valparaíso", "Universidad", ["Medicina", "Enfermería", "Obstetricia"], "2025-01-01", "2027-12-31"], ["Pontificia Universidad Católica de Valparaíso", "Universidad", ["Medicina", "Kinesiología"], "2024-03-01", "2027-02-28"], ["Universidad Andrés Bello", "Universidad", ["Enfermería", "Nutrición"], "2026-01-01", "2028-12-31"], ["Universidad de Viña del Mar", "Universidad", ["Kinesiología", "TENS"], "2025-07-01", "2027-06-30"], ["Instituto Profesional AIEP", "Instituto profesional", ["TENS"], "2024-01-01", "2026-11-30"]] },
  { nombre: "CleverSalud Medicina Inteligente Rancagua", slug: "rancagua", tipo: "Centro médico", estado: "ACTIVO", dom: "rancagua", est: [3, 5, 4, 3, 23, 3, 0], otros: ["Imagenología"],
    inst: [["Universidad de O'Higgins", "Universidad", ["Medicina", "Enfermería", "Obstetricia"], "2025-03-01", "2028-02-28"], ["INACAP Rancagua", "Instituto profesional", ["TENS"], "2026-01-01", "2027-12-31"], ["Universidad Santo Tomás", "Universidad", ["Kinesiología", "Nutrición"], "2024-04-01", "2027-01-31"]] },
  { nombre: "Clínica Vista a Machalí · CleverSalud", slug: "vistamachali", tipo: "Clínica", estado: "ACTIVO", dom: "machali", est: [4, 8, 6, 5, 31, 4, 0], otros: [],
    inst: [["Universidad de Aconcagua", "Universidad", ["Medicina", "Enfermería", "Obstetricia"], "2026-01-01", "2028-12-31"], ["Universidad de O'Higgins", "Universidad", ["Medicina", "Kinesiología"], "2024-03-01", "2027-06-30"], ["Instituto Profesional AIEP", "Instituto profesional", ["TENS"], "2024-01-01", "2026-11-30"]] },
  { nombre: "Clínica CleverSalud Barnechea", slug: "barnechea", tipo: "Clínica", estado: "EN_IMPLEMENTACION", dom: "barnechea", est: [6, 3, 1, 0, 0, 0, 0], otros: [],
    inst: [["Universidad de los Andes", "Universidad", ["Medicina", "Kinesiología"], "2026-12-01", "2029-11-30"], ["Universidad Mayor", "Universidad", ["Enfermería"], "2026-12-01", "2028-11-30"], ["Duoc UC", "Instituto profesional", ["TENS"], "2026-12-01", "2026-12-01"]] },
];

const rut = () => { const n = 18_000_000 + Math.floor(azar() * 4_000_000); let s = 0, m = 2; for (const d of String(n).split("").reverse()) { s += +d * m; m = m === 7 ? 2 : m + 1; } const v = 11 - (s % 11); return `${n.toLocaleString("es-CL")}-${v === 11 ? 0 : v === 10 ? "K" : v}`; };

async function main() {
  const hash = await bcrypt.hash("demo1234", 10);
  const usuario = (email: string, nombre: string, esAdminRanvi = false) =>
    prisma.usuario.upsert({ where: { email }, update: {}, create: { email, nombre, passwordHash: hash, esAdminRanvi } });

  await usuario("admin@ranvi.demo", "Equipo Ranvi", true);

  for (const d of PRESTADORES) {
    if (await prisma.prestador.findUnique({ where: { slug: d.slug } })) { console.log("ya existe", d.slug); continue; }
    const p = await prisma.prestador.create({ data: { nombre: d.nombre, slug: d.slug, tipo: d.tipo, estado: d.estado } });

    const { servicios, insts, alumnos } = await conPrestador(p.id, async (tx) => {
      const servicios = [];
      for (const [i, nombre] of [...DP42, ...d.otros].entries())
        servicios.push(await tx.servicio.create({ data: { prestadorId: p.id, nombre, esPuntoVerificacion: i < DP42.length } }));
      const insts = [];
      for (const [nombre, tipo, carreras, inicio, termino] of d.inst) {
        const ins = await tx.institucionEducacional.create({ data: { prestadorId: p.id, nombre, tipo } });
        await tx.convenio.create({ data: { prestadorId: p.id, institucionId: ins.id, inicio: new Date(inicio), termino: new Date(termino) } });
        insts.push({ ins, carreras });
      }
      for (const nombre of ["Carné de identidad", "Currículum", "Certificado de vacunas", "Seguro escolar"])
        await tx.requisito.create({ data: { prestadorId: p.id, nombre, origen: "hospital" } });

      const alumnos = [];
      const clinicos = servicios.filter((s) => s.nombre !== "Dirección o gerencia");
      for (const [e, n] of d.est.entries()) for (let k = 0; k < n; k++) {
        const { ins, carreras } = elegir(insts);
        const carrera = elegir(carreras);
        const a = await tx.alumno.create({ data: { prestadorId: p.id, institucionId: ins.id, rut: rut(), nombre: `${elegir(NOMBRES)} ${elegir(APELLIDOS)} ${elegir(APELLIDOS)}`, carrera, nivel: carrera === "Medicina" ? "Internado" : "Práctica profesional" } });
        const sv = elegir(clinicos);
        const pr = await tx.practica.create({ data: { prestadorId: p.id, alumnoId: a.id, servicios: [sv.id], inicio: new Date("2026-12-01"), termino: new Date("2027-02-26"), estado: ESTADOS[e] } });
        if (ESTADOS[e] === "EN_PRACTICA" && azar() < 0.15)
          await tx.asistencia.create({ data: { prestadorId: p.id, practicaId: pr.id, servicioId: sv.id, tipo: "ENTRADA", fechaHora: new Date(), dispositivo: "ejemplo" } });
        alumnos.push(a);
      }
      return { servicios, insts, alumnos };
    });

    // Una persona por rol, para probar cada vista.
    const roles: [Rol, string, string, object][] = [
      ["CALIDAD", `calidad@${d.dom}.demo`, "Paula Henríquez", {}],
      ["JEFE_SERVICIO", `jefe@${d.dom}.demo`, "Rodrigo Valenzuela", { servicioId: servicios.find((s) => s.nombre === "Medicina")!.id }],
      ["SERVICIO_DESTINO", `servicio@${d.dom}.demo`, "Carolina Pérez", { servicioId: servicios.find((s) => s.nombre === "Urgencia")!.id }],
      ["INSTITUCION", `universidad@${d.dom}.demo`, "Coordinación " + insts[0].ins.nombre, { institucionId: insts[0].ins.id }],
      ["ALUMNO", `alumno@${d.dom}.demo`, alumnos[0]?.nombre ?? "Alumno de ejemplo", { alumnoId: alumnos[0]?.id }],
      ["DIRECCION", `direccion@${d.dom}.demo`, "Dirección médica", {}],
    ];
    for (const [rol, email, nombre, extra] of roles) {
      const u = await usuario(email, nombre);
      await prisma.membresia.create({ data: { usuarioId: u.id, prestadorId: p.id, rol, ...extra } });
    }
    console.log("creado", d.slug, alumnos.length, "alumnos");
  }

  // Una persona de Calidad que trabaja en dos prestadores (para probar el selector).
  const red = await usuario("calidad@red.demo", "Calidad Red CleverSalud");
  for (const slug of ["miradorpenuelas", "rancagua"]) {
    const p = await prisma.prestador.findUniqueOrThrow({ where: { slug } });
    await prisma.membresia.upsert({ where: { usuarioId_prestadorId_rol: { usuarioId: red.id, prestadorId: p.id, rol: "CALIDAD" } }, update: {}, create: { usuarioId: red.id, prestadorId: p.id, rol: "CALIDAD" } });
  }
}

main().finally(() => prisma.$disconnect());
