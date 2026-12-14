-- CreateEnum
CREATE TYPE "EstadoPrestador" AS ENUM ('ACTIVO', 'EN_IMPLEMENTACION', 'SUSPENDIDO');

-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('CALIDAD', 'JEFE_SERVICIO', 'SERVICIO_DESTINO', 'INSTITUCION', 'ALUMNO', 'DIRECCION');

-- CreateEnum
CREATE TYPE "EstadoPractica" AS ENUM ('INSCRITO', 'DOCUMENTACION_PENDIENTE', 'EN_REVISION', 'HABILITADO', 'EN_PRACTICA', 'EVALUADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "EstadoDocumento" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "TipoMarca" AS ENUM ('ENTRADA', 'SALIDA');

-- CreateEnum
CREATE TYPE "EstadoValidacion" AS ENUM ('PENDIENTE', 'VALIDADO', 'RECHAZADO');

-- CreateTable
CREATE TABLE "Prestador" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "tipo" TEXT NOT NULL DEFAULT 'Clínica',
    "estado" "EstadoPrestador" NOT NULL DEFAULT 'EN_IMPLEMENTACION',
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Prestador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Usuario" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "esAdminRanvi" BOOLEAN NOT NULL DEFAULT false,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sesion" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "usuarioId" UUID NOT NULL,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Sesion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membresia" (
    "id" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "rol" "Rol" NOT NULL,
    "institucionId" UUID,
    "alumnoId" UUID,
    "servicioId" UUID,
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Membresia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Servicio" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "esPuntoVerificacion" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Servicio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InstitucionEducacional" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "rut" TEXT,
    "tipo" TEXT NOT NULL DEFAULT 'Universidad',
    "contacto" TEXT,

    CONSTRAINT "InstitucionEducacional_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Convenio" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "institucionId" UUID NOT NULL,
    "inicio" DATE NOT NULL,
    "termino" DATE NOT NULL,
    "unidadCobro" TEXT,
    "valor" DECIMAL(12,2),
    "pdfFirmado" TEXT,

    CONSTRAINT "Convenio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cupo" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "periodo" TEXT NOT NULL,
    "servicioId" UUID NOT NULL,
    "carrera" TEXT NOT NULL,
    "nivel" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "alumnosPorCupo" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "Cupo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CupoInstitucion" (
    "cupoId" UUID NOT NULL,
    "institucionId" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,

    CONSTRAINT "CupoInstitucion_pkey" PRIMARY KEY ("cupoId","institucionId")
);

-- CreateTable
CREATE TABLE "Alumno" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "institucionId" UUID NOT NULL,
    "rut" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "carrera" TEXT NOT NULL,
    "nivel" TEXT NOT NULL,
    "fotoReferencia" TEXT,

    CONSTRAINT "Alumno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Practica" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "alumnoId" UUID NOT NULL,
    "cupoId" UUID,
    "servicios" TEXT[],
    "inicio" DATE NOT NULL,
    "termino" DATE NOT NULL,
    "estado" "EstadoPractica" NOT NULL DEFAULT 'INSCRITO',

    CONSTRAINT "Practica_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Requisito" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "origen" TEXT NOT NULL DEFAULT 'hospital',
    "obligatorio" BOOLEAN NOT NULL DEFAULT true,
    "vigenciaDias" INTEGER,
    "serviciosIds" TEXT[],

    CONSTRAINT "Requisito_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentoAlumno" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "practicaId" UUID NOT NULL,
    "requisitoId" UUID NOT NULL,
    "archivo" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "vigente" BOOLEAN NOT NULL DEFAULT true,
    "cargadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "estado" "EstadoDocumento" NOT NULL DEFAULT 'PENDIENTE',
    "observacion" TEXT,
    "revisorId" UUID,
    "revisadoEn" TIMESTAMP(3),

    CONSTRAINT "DocumentoAlumno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActividadPermitida" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "carrera" TEXT NOT NULL,
    "nivel" TEXT NOT NULL,
    "procedimiento" TEXT NOT NULL,
    "nivelSupervision" TEXT NOT NULL,

    CONSTRAINT "ActividadPermitida_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Asistencia" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "practicaId" UUID NOT NULL,
    "servicioId" UUID NOT NULL,
    "tipo" "TipoMarca" NOT NULL,
    "fechaHora" TIMESTAMP(3) NOT NULL,
    "foto" TEXT,
    "dispositivo" TEXT,
    "estado" "EstadoValidacion" NOT NULL DEFAULT 'PENDIENTE',
    "validadoPorId" UUID,
    "validadoEn" TIMESTAMP(3),

    CONSTRAINT "Asistencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CierreAsistencia" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "institucionId" UUID NOT NULL,
    "mes" TEXT NOT NULL,
    "alumnos" INTEGER NOT NULL,
    "diasValidados" INTEGER NOT NULL,
    "horasValidadas" DECIMAL(8,2) NOT NULL,
    "pdf" TEXT,
    "cerradoPorId" UUID NOT NULL,
    "cerradoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "conformidadPorId" UUID,
    "conformidadEn" TIMESTAMP(3),

    CONSTRAINT "CierreAsistencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PautaSupervision" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "items" JSONB NOT NULL,
    "puntosVerificacionIds" TEXT[],

    CONSTRAINT "PautaSupervision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evaluacion" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "practicaId" UUID NOT NULL,
    "pautaId" UUID NOT NULL,
    "evaluadorId" UUID NOT NULL,
    "rolEvaluador" "Rol" NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resultado" JSONB NOT NULL,
    "pdf" TEXT,
    "cerrada" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Evaluacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notificacion" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "destinatario" TEXT NOT NULL,
    "canal" TEXT NOT NULL DEFAULT 'correo',
    "evento" TEXT NOT NULL,
    "enviadaEn" TIMESTAMP(3),
    "estado" TEXT NOT NULL DEFAULT 'pendiente',

    CONSTRAINT "Notificacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoAuditoria" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidadId" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "usuarioId" UUID,
    "fechaHora" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "antes" JSONB,
    "despues" JSONB,

    CONSTRAINT "EventoAuditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Prestador_slug_key" ON "Prestador"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Usuario_email_key" ON "Usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Sesion_tokenHash_key" ON "Sesion"("tokenHash");

-- CreateIndex
CREATE INDEX "Membresia_prestadorId_idx" ON "Membresia"("prestadorId");

-- CreateIndex
CREATE UNIQUE INDEX "Membresia_usuarioId_prestadorId_rol_key" ON "Membresia"("usuarioId", "prestadorId", "rol");

-- CreateIndex
CREATE UNIQUE INDEX "Servicio_prestadorId_nombre_key" ON "Servicio"("prestadorId", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "InstitucionEducacional_prestadorId_nombre_key" ON "InstitucionEducacional"("prestadorId", "nombre");

-- CreateIndex
CREATE INDEX "Convenio_prestadorId_institucionId_idx" ON "Convenio"("prestadorId", "institucionId");

-- CreateIndex
CREATE INDEX "Cupo_prestadorId_idx" ON "Cupo"("prestadorId");

-- CreateIndex
CREATE UNIQUE INDEX "Alumno_prestadorId_rut_key" ON "Alumno"("prestadorId", "rut");

-- CreateIndex
CREATE INDEX "Practica_prestadorId_estado_idx" ON "Practica"("prestadorId", "estado");

-- CreateIndex
CREATE INDEX "DocumentoAlumno_prestadorId_practicaId_idx" ON "DocumentoAlumno"("prestadorId", "practicaId");

-- CreateIndex
CREATE INDEX "Asistencia_prestadorId_estado_idx" ON "Asistencia"("prestadorId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "CierreAsistencia_prestadorId_institucionId_mes_key" ON "CierreAsistencia"("prestadorId", "institucionId", "mes");

-- CreateIndex
CREATE INDEX "EventoAuditoria_prestadorId_entidad_entidadId_idx" ON "EventoAuditoria"("prestadorId", "entidad", "entidadId");

-- AddForeignKey
ALTER TABLE "Sesion" ADD CONSTRAINT "Sesion_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membresia" ADD CONSTRAINT "Membresia_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membresia" ADD CONSTRAINT "Membresia_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Servicio" ADD CONSTRAINT "Servicio_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstitucionEducacional" ADD CONSTRAINT "InstitucionEducacional_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Convenio" ADD CONSTRAINT "Convenio_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Convenio" ADD CONSTRAINT "Convenio_institucionId_fkey" FOREIGN KEY ("institucionId") REFERENCES "InstitucionEducacional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cupo" ADD CONSTRAINT "Cupo_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cupo" ADD CONSTRAINT "Cupo_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "Servicio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CupoInstitucion" ADD CONSTRAINT "CupoInstitucion_cupoId_fkey" FOREIGN KEY ("cupoId") REFERENCES "Cupo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CupoInstitucion" ADD CONSTRAINT "CupoInstitucion_institucionId_fkey" FOREIGN KEY ("institucionId") REFERENCES "InstitucionEducacional"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alumno" ADD CONSTRAINT "Alumno_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alumno" ADD CONSTRAINT "Alumno_institucionId_fkey" FOREIGN KEY ("institucionId") REFERENCES "InstitucionEducacional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Practica" ADD CONSTRAINT "Practica_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Practica" ADD CONSTRAINT "Practica_alumnoId_fkey" FOREIGN KEY ("alumnoId") REFERENCES "Alumno"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Practica" ADD CONSTRAINT "Practica_cupoId_fkey" FOREIGN KEY ("cupoId") REFERENCES "Cupo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Requisito" ADD CONSTRAINT "Requisito_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoAlumno" ADD CONSTRAINT "DocumentoAlumno_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoAlumno" ADD CONSTRAINT "DocumentoAlumno_practicaId_fkey" FOREIGN KEY ("practicaId") REFERENCES "Practica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentoAlumno" ADD CONSTRAINT "DocumentoAlumno_requisitoId_fkey" FOREIGN KEY ("requisitoId") REFERENCES "Requisito"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActividadPermitida" ADD CONSTRAINT "ActividadPermitida_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asistencia" ADD CONSTRAINT "Asistencia_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asistencia" ADD CONSTRAINT "Asistencia_practicaId_fkey" FOREIGN KEY ("practicaId") REFERENCES "Practica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asistencia" ADD CONSTRAINT "Asistencia_servicioId_fkey" FOREIGN KEY ("servicioId") REFERENCES "Servicio"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CierreAsistencia" ADD CONSTRAINT "CierreAsistencia_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CierreAsistencia" ADD CONSTRAINT "CierreAsistencia_institucionId_fkey" FOREIGN KEY ("institucionId") REFERENCES "InstitucionEducacional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PautaSupervision" ADD CONSTRAINT "PautaSupervision_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evaluacion" ADD CONSTRAINT "Evaluacion_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evaluacion" ADD CONSTRAINT "Evaluacion_practicaId_fkey" FOREIGN KEY ("practicaId") REFERENCES "Practica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evaluacion" ADD CONSTRAINT "Evaluacion_pautaId_fkey" FOREIGN KEY ("pautaId") REFERENCES "PautaSupervision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notificacion" ADD CONSTRAINT "Notificacion_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoAuditoria" ADD CONSTRAINT "EventoAuditoria_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;
