/*
  Warnings:

  - You are about to drop the column `cupoId` on the `Practica` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "Practica" DROP CONSTRAINT "Practica_cupoId_fkey";

-- AlterTable
ALTER TABLE "Alumno" ADD COLUMN     "email" TEXT;

-- AlterTable
ALTER TABLE "InstitucionEducacional" ADD COLUMN     "carreras" TEXT[];

-- AlterTable
ALTER TABLE "Practica" DROP COLUMN "cupoId";

-- CreateTable
CREATE TABLE "PracticaCupo" (
    "practicaId" UUID NOT NULL,
    "cupoId" UUID NOT NULL,
    "prestadorId" UUID NOT NULL,

    CONSTRAINT "PracticaCupo_pkey" PRIMARY KEY ("practicaId","cupoId")
);

-- CreateIndex
CREATE INDEX "PracticaCupo_cupoId_idx" ON "PracticaCupo"("cupoId");

-- AddForeignKey
ALTER TABLE "PracticaCupo" ADD CONSTRAINT "PracticaCupo_practicaId_fkey" FOREIGN KEY ("practicaId") REFERENCES "Practica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PracticaCupo" ADD CONSTRAINT "PracticaCupo_cupoId_fkey" FOREIGN KEY ("cupoId") REFERENCES "Cupo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Aislamiento por prestador (igual que el resto de las tablas).
ALTER TABLE "PracticaCupo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PracticaCupo" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "PracticaCupo"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());
