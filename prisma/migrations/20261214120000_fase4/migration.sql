-- AlterTable
ALTER TABLE "ActividadPermitida" ADD COLUMN     "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Notificacion" ADD COLUMN     "creadaEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "detalle" TEXT,
ADD COLUMN     "enlace" TEXT;

-- AlterTable
ALTER TABLE "Prestador" ADD COLUMN     "correoPrueba" TEXT;

-- AlterTable
ALTER TABLE "Servicio" ADD COLUMN     "esDireccion" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "AlertaRegla" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "clave" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "destinos" TEXT[],
    "copia" TEXT[],
    "asunto" TEXT NOT NULL,
    "cuerpo" TEXT NOT NULL,
    "boton" TEXT NOT NULL,
    "cuando" TEXT NOT NULL,
    "editadaEn" TIMESTAMP(3),

    CONSTRAINT "AlertaRegla_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlertaEnvio" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "clave" TEXT NOT NULL,
    "firma" TEXT NOT NULL,
    "asunto" TEXT NOT NULL,
    "para" TEXT NOT NULL,
    "estado" TEXT NOT NULL,
    "prueba" BOOLEAN NOT NULL DEFAULT false,
    "detalle" TEXT,
    "fechaHora" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlertaEnvio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PanelGrafico" (
    "id" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,
    "usuarioId" UUID NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "config" JSONB NOT NULL,

    CONSTRAINT "PanelGrafico_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AlertaRegla_prestadorId_clave_key" ON "AlertaRegla"("prestadorId", "clave");

-- CreateIndex
CREATE INDEX "AlertaEnvio_prestadorId_fechaHora_idx" ON "AlertaEnvio"("prestadorId", "fechaHora");

-- CreateIndex
CREATE INDEX "AlertaEnvio_prestadorId_firma_idx" ON "AlertaEnvio"("prestadorId", "firma");

-- CreateIndex
CREATE INDEX "PanelGrafico_prestadorId_usuarioId_idx" ON "PanelGrafico"("prestadorId", "usuarioId");

-- CreateIndex
CREATE INDEX "ActividadPermitida_prestadorId_carrera_nivel_idx" ON "ActividadPermitida"("prestadorId", "carrera", "nivel");

-- CreateIndex
CREATE INDEX "Notificacion_prestadorId_estado_idx" ON "Notificacion"("prestadorId", "estado");

-- AddForeignKey
ALTER TABLE "AlertaRegla" ADD CONSTRAINT "AlertaRegla_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertaEnvio" ADD CONSTRAINT "AlertaEnvio_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PanelGrafico" ADD CONSTRAINT "PanelGrafico_prestadorId_fkey" FOREIGN KEY ("prestadorId") REFERENCES "Prestador"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Aislamiento por prestador en las tablas nuevas.
ALTER TABLE "AlertaRegla" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AlertaRegla" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "AlertaRegla"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "AlertaEnvio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AlertaEnvio" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "AlertaEnvio"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());
-- El historial de alertas no se edita ni se borra.
REVOKE UPDATE, DELETE ON "AlertaEnvio" FROM cc_app;

ALTER TABLE "PanelGrafico" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PanelGrafico" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "PanelGrafico"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

-- El punto "Dirección o gerencia" solo mide los elementos 1 y 2.
-- (RLS forzado también aplica al dueño, así que se suspende solo durante este UPDATE.)
ALTER TABLE "Servicio" NO FORCE ROW LEVEL SECURITY;
UPDATE "Servicio" SET "esDireccion" = true WHERE "nombre" = 'Dirección o gerencia';
ALTER TABLE "Servicio" FORCE ROW LEVEL SECURITY;
