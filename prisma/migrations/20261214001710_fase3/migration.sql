-- AlterTable
ALTER TABLE "Asistencia" ADD COLUMN     "motivoRechazo" TEXT;

-- AlterTable
ALTER TABLE "Servicio" ADD COLUMN     "codigoQr" TEXT NOT NULL DEFAULT replace((gen_random_uuid())::text, '-'::text, ''::text);
