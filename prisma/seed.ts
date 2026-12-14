// Datos de ejemplo: los 4 prestadores del prototipo, cada uno con datos distintos.
// Solo para desarrollo. Clave de todos los usuarios de ejemplo: demo1234
import { PrismaClient, EstadoPractica, Rol, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const ALMACEN = path.resolve(process.env.STORAGE_DIR ?? "almacenamiento");
// PDF mínimo de una página que dice "Documento de ejemplo".
const PDF_EJEMPLO = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj 4 0 obj<</Length 52>>stream\nBT /F1 24 Tf 72 700 Td (Documento de ejemplo) Tj ET\nendstream endobj 5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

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
// dp: datos que mueven el cumplimiento DP 4.2 de cada prestador (para que los 4 se vean distintos).
// sinActs: carreras sin listado de actividades; evalFalta: servicios con evaluaciones atrasadas;
// sinPauta: puntos sin pauta de supervisión; porDefinir: carrera con una actividad sin nivel de supervisión.
type Dp = { sinActs: string[]; evalFalta: string[]; sinPauta: string[]; porDefinir?: string };
type Def = { nombre: string; slug: string; tipo: string; estado: "ACTIVO" | "EN_IMPLEMENTACION"; dom: string; est: number[]; otros: string[]; inst: Inst[]; dp: Dp };

const PRESTADORES: Def[] = [
  { nombre: "Clínica Mirador de Peñuelas · CleverSalud", slug: "miradorpenuelas", tipo: "Clínica", estado: "ACTIVO", dom: "penuelas", est: [9, 21, 14, 11, 72, 19, 2], otros: ["Cirugía", "UCI adulto", "Neonatología"],
    inst: [["Universidad de Valparaíso", "Universidad", ["Medicina", "Enfermería", "Obstetricia"], "2025-01-01", "2027-12-31"], ["Pontificia Universidad Católica de Valparaíso", "Universidad", ["Medicina", "Kinesiología"], "2024-03-01", "2027-02-28"], ["Universidad Andrés Bello", "Universidad", ["Enfermería", "Nutrición"], "2026-01-01", "2028-12-31"], ["Universidad de Viña del Mar", "Universidad", ["Kinesiología", "TENS"], "2025-07-01", "2027-06-30"], ["Instituto Profesional AIEP", "Instituto profesional", ["TENS"], "2024-01-01", "2026-11-30"]],
    dp: { sinActs: ["Nutrición"], evalFalta: ["Medicina"], sinPauta: ["Obstetricia"] } },
  { nombre: "CleverSalud Medicina Inteligente Rancagua", slug: "rancagua", tipo: "Centro médico", estado: "ACTIVO", dom: "rancagua", est: [3, 5, 4, 3, 23, 3, 0], otros: ["Imagenología"],
    inst: [["Universidad de O'Higgins", "Universidad", ["Medicina", "Enfermería", "Obstetricia"], "2025-03-01", "2028-02-28"], ["INACAP Rancagua", "Instituto profesional", ["TENS"], "2026-01-01", "2027-12-31"], ["Universidad Santo Tomás", "Universidad", ["Kinesiología", "Nutrición"], "2024-04-01", "2027-01-31"]],
    dp: { sinActs: [], evalFalta: ["Urgencia"], sinPauta: [] } },
  { nombre: "Clínica Vista a Machalí · CleverSalud", slug: "vistamachali", tipo: "Clínica", estado: "ACTIVO", dom: "machali", est: [4, 8, 6, 5, 31, 4, 0], otros: [],
    inst: [["Universidad de Aconcagua", "Universidad", ["Medicina", "Enfermería", "Obstetricia"], "2026-01-01", "2028-12-31"], ["Universidad de O'Higgins", "Universidad", ["Medicina", "Kinesiología"], "2024-03-01", "2027-06-30"], ["Instituto Profesional AIEP", "Instituto profesional", ["TENS"], "2024-01-01", "2026-11-30"]],
    dp: { sinActs: ["Kinesiología"], evalFalta: ["Medicina", "Pediatría"], sinPauta: [], porDefinir: "Medicina" } },
  { nombre: "Clínica CleverSalud Barnechea", slug: "barnechea", tipo: "Clínica", estado: "EN_IMPLEMENTACION", dom: "barnechea", est: [6, 3, 1, 0, 0, 0, 0], otros: [],
    inst: [["Universidad de los Andes", "Universidad", ["Medicina", "Kinesiología"], "2026-12-01", "2029-11-30"], ["Universidad Mayor", "Universidad", ["Enfermería"], "2026-12-01", "2028-11-30"], ["Duoc UC", "Instituto profesional", ["TENS"], "2026-12-01", "2026-12-01"]],
    dp: { sinActs: ["Kinesiología", "TENS"], evalFalta: [], sinPauta: [] } },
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

    const { servicios, insts, alumnos, demo } = await conPrestador(p.id, async (tx) => {
      const servicios = [];
      for (const [i, nombre] of [...DP42, ...d.otros].entries())
        servicios.push(await tx.servicio.create({ data: { prestadorId: p.id, nombre, esPuntoVerificacion: i < DP42.length, esDireccion: i === 0 } }));
      const insts = [];
      for (const [nombre, tipo, carreras, inicio, termino] of d.inst) {
        const ins = await tx.institucionEducacional.create({ data: { prestadorId: p.id, nombre, tipo, carreras } });
        await tx.convenio.create({ data: { prestadorId: p.id, institucionId: ins.id, inicio: new Date(inicio), termino: new Date(termino), unidadCobro: "día" } });
        insts.push({ ins, carreras });
      }
      const reqs = [];
      for (const nombre of ["Carné de identidad", "Currículum", "Certificado de vacunas", "Seguro escolar"])
        reqs.push(await tx.requisito.create({ data: { prestadorId: p.id, nombre, origen: nombre === "Certificado de vacunas" ? "pauta" : "hospital" } }));

      // Un archivo de ejemplo por prestador, que usan todos los documentos sembrados.
      const clave = `${p.id}/ejemplo.pdf`;
      await mkdir(path.join(ALMACEN, p.id), { recursive: true });
      await writeFile(path.join(ALMACEN, clave), PDF_EJEMPLO);

      const clinicos = servicios.filter((s) => s.nombre !== "Dirección o gerencia");
      const plan: { ins: (typeof insts)[number]["ins"]; carrera: string; sv: (typeof servicios)[number]; estado: EstadoPractica }[] = [];
      for (const [e, n] of d.est.entries()) for (let k = 0; k < n; k++) {
        const { ins, carreras } = elegir(insts);
        plan.push({ ins, carrera: elegir(carreras), sv: elegir(clinicos), estado: ESTADOS[e] });
      }
      // Cupos que alcanzan para lo inscrito, con algunos libres.
      const grupos = new Map<string, typeof plan>();
      for (const x of plan) { const k = `${x.sv.id}|${x.carrera}`; grupos.set(k, [...(grupos.get(k) ?? []), x]); }
      const cupoDe = new Map<string, string>();
      for (const [k, xs] of grupos) {
        const [servicioId, carrera] = k.split("|");
        const porCupo = xs.length > 6 ? 3 : 1;
        const ocupan = xs.filter((x) => !["EVALUADO", "RECHAZADO"].includes(x.estado)).length;
        const cantidad = Math.max(1, Math.ceil((ocupan + Math.floor(azar() * 3)) / porCupo));
        const c = await tx.cupo.create({ data: { prestadorId: p.id, periodo: "2027-1", servicioId, carrera, nivel: carrera === "Medicina" ? "Internado" : "Práctica profesional", cantidad, alumnosPorCupo: porCupo } });
        const conAcceso = insts.filter((i) => i.carreras.includes(carrera)).map((i) => i.ins.id);
        await tx.cupoInstitucion.createMany({ data: conAcceso.map((institucionId) => ({ cupoId: c.id, institucionId, prestadorId: p.id })) });
        cupoDe.set(k, c.id);
      }

      const alumnos = [];
      const practicas: { id: string }[] = [];
      for (const x of plan) {
        const a = await tx.alumno.create({ data: { prestadorId: p.id, institucionId: x.ins.id, rut: rut(), nombre: `${elegir(NOMBRES)} ${elegir(APELLIDOS)} ${elegir(APELLIDOS)}`, carrera: x.carrera, nivel: x.carrera === "Medicina" ? "Internado" : "Práctica profesional" } });
        const pr = await tx.practica.create({ data: { prestadorId: p.id, alumnoId: a.id, servicios: [x.sv.id], inicio: new Date("2026-11-02"), termino: new Date("2027-02-26"), estado: x.estado } });
        await tx.practicaCupo.create({ data: { practicaId: pr.id, cupoId: cupoDe.get(`${x.sv.id}|${x.carrera}`)!, prestadorId: p.id } });
        await tx.eventoAuditoria.create({ data: { prestadorId: p.id, entidad: "alumno", entidadId: a.id, accion: "inscribir", fechaHora: new Date("2026-11-20T12:00:00Z") } });
        // Documentos coherentes con el estado.
        const todos = ["EN_REVISION", "HABILITADO", "EN_PRACTICA", "EVALUADO"].includes(x.estado);
        const subidos = todos ? reqs : x.estado === "DOCUMENTACION_PENDIENTE" ? reqs.slice(0, 1 + Math.floor(azar() * 3)) : [];
        for (const [i, r] of subidos.entries()) {
          const estado = x.estado === "EN_REVISION" ? "PENDIENTE" : todos ? "APROBADO" : i === 0 && azar() < 0.4 ? "RECHAZADO" : "PENDIENTE";
          await tx.documentoAlumno.create({ data: { prestadorId: p.id, practicaId: pr.id, requisitoId: r.id, archivo: clave, estado, observacion: estado === "RECHAZADO" ? "El documento está vencido. Sube uno vigente." : null, revisadoEn: estado === "PENDIENTE" ? null : new Date() } });
        }
        alumnos.push(a);
        practicas.push(pr);
      }
      // Pauta de supervisión de ejemplo (aplica a todos los puntos de verificación).
      const conPauta = d.dp.sinPauta.length ? servicios.filter((s) => s.esPuntoVerificacion && !d.dp.sinPauta.includes(s.nombre)).map((s) => s.id) : [];
      const pauta = await tx.pautaSupervision.create({ data: { prestadorId: p.id, nombre: "Pauta de supervisión de práctica clínica", items: [
        "Se presenta puntual y con el uniforme y la identificación correctos",
        "Realiza la higiene de manos según el protocolo institucional",
        "Identifica correctamente al paciente antes de cada procedimiento",
        "Realiza solo los procedimientos permitidos para su carrera y nivel",
        "Registra en la ficha clínica bajo supervisión",
      ], puntosVerificacionIds: conPauta } });

      // Actividades permitidas por carrera y nivel (DP 4.2, EM 1 y 2).
      const ACTS: Record<string, string[]> = {
        Medicina: ["Anamnesis y examen físico completo", "Indicaciones médicas con firma del tutor", "Procedimientos menores: sutura simple y punción venosa", "Presentación de pacientes en visita"],
        Enfermería: ["Control de signos vitales", "Administración de medicamentos orales y endovenosos", "Curaciones simples y avanzadas", "Instalación de vía venosa periférica"],
        Obstetricia: ["Control prenatal", "Monitoreo fetal", "Atención del parto normal con matrona presente"],
        Kinesiología: ["Kinesiterapia respiratoria", "Movilización precoz del paciente hospitalizado"],
        Nutrición: ["Evaluación nutricional", "Indicación de régimen bajo supervisión"],
        TENS: ["Control de signos vitales", "Aseo y confort del paciente", "Traslado de pacientes"],
      };
      const carrerasConAlumnos = [...new Set(plan.map((x) => x.carrera))];
      for (const c of carrerasConAlumnos) {
        if (d.dp.sinActs.includes(c)) continue;
        const nivel = c === "Medicina" ? "Internado" : "Práctica profesional";
        await tx.actividadPermitida.createMany({ data: (ACTS[c] ?? ["Actividades de observación clínica"]).map((procedimiento, i) => ({
          prestadorId: p.id, carrera: c, nivel, procedimiento,
          nivelSupervision: d.dp.porDefinir === c && i === 0 ? "Por definir" : i === 0 ? "Indirecta: el tutor está disponible en el servicio" : "Directa: el tutor está presente",
        })) });
      }

      // Asistencia desde noviembre para quienes están en práctica: días hábiles hasta ayer validados, ayer pendiente.
      const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
      const marcas: Prisma.AsistenciaCreateManyInput[] = [];
      plan.forEach((x, i) => {
        if (x.estado !== "EN_PRACTICA") return;
        const pr = practicas[i];
        for (let d = new Date("2026-11-02T12:00:00Z"); d.toISOString().slice(0, 10) < hoy; d = new Date(+d + 86_400_000)) {
          if ([0, 6].includes(d.getUTCDay()) || azar() < 0.08) continue;
          const dia = d.toISOString().slice(0, 10);
          const ayer = +new Date(hoy) - +new Date(dia) <= 86_400_000 * 3;
          const estado = ayer && azar() < 0.5 ? "PENDIENTE" : "VALIDADO";
          const ent = new Date(`${dia}T${String(7 + Math.floor(azar() * 2)).padStart(2, "0")}:${String(Math.floor(azar() * 60)).padStart(2, "0")}:00-03:00`);
          const sal = new Date(+ent + (8.5 + azar()) * 3600_000);
          for (const [tipo, fechaHora] of [["ENTRADA", ent], ["SALIDA", sal]] as const)
            marcas.push({ prestadorId: p.id, practicaId: pr.id, servicioId: x.sv.id, tipo, fechaHora, foto: clave, dispositivo: "ejemplo", estado, validadoEn: estado === "VALIDADO" ? sal : null });
        }
      });
      await tx.asistencia.createMany({ data: marcas });

      // Evaluaciones periódicas: al día, salvo en los servicios marcados como atrasados.
      const evals: Prisma.EvaluacionCreateManyInput[] = [];
      plan.forEach((x, i) => {
        if (x.estado !== "EN_PRACTICA" && x.estado !== "EVALUADO") return;
        if (d.dp.evalFalta.includes(x.sv.nombre) && azar() < 0.5) return;
        const fecha = new Date(Date.now() - (4 + Math.floor(azar() * 22)) * 86_400_000);
        evals.push({ prestadorId: p.id, practicaId: practicas[i].id, pautaId: pauta.id, evaluadorId: p.id, rolEvaluador: "JEFE_SERVICIO", fecha, cerrada: true, pdf: clave,
          resultado: { items: [], logro: 70 + Math.floor(azar() * 7) * 5, observacion: "Evaluación de ejemplo." } });
      });
      await tx.evaluacion.createMany({ data: evals });

      const demo = alumnos[plan.findIndex((x) => x.estado === "EN_PRACTICA")] ?? alumnos[plan.findIndex((x) => x.estado === "DOCUMENTACION_PENDIENTE")] ?? alumnos[0];
      return { servicios, insts, alumnos, demo };
    });

    // Una persona por rol, para probar cada vista.
    const roles: [Rol, string, string, object][] = [
      ["CALIDAD", `calidad@${d.dom}.demo`, "Paula Henríquez", {}],
      ["JEFE_SERVICIO", `jefe@${d.dom}.demo`, "Rodrigo Valenzuela", { servicioId: servicios.find((s) => s.nombre === "Medicina")!.id }],
      ["SERVICIO_DESTINO", `servicio@${d.dom}.demo`, "Carolina Pérez", { servicioId: servicios.find((s) => s.nombre === "Urgencia")!.id }],
      ["INSTITUCION", `universidad@${d.dom}.demo`, "Coordinación " + insts[0].ins.nombre, { institucionId: insts[0].ins.id }],
      ["ALUMNO", `alumno@${d.dom}.demo`, demo?.nombre ?? "Alumno de ejemplo", { alumnoId: demo?.id }],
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
