-- Aislamiento por prestador con Row Level Security.
-- La aplicación se conecta con el rol cc_app (no dueño). Cada consulta corre
-- dentro de una transacción que fija app.prestador_id (ver src/lib/db.ts).
-- Sin ese valor, las tablas de un prestador no devuelven ni aceptan filas.

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cc_app') THEN
    CREATE ROLE cc_app LOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO cc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO cc_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO cc_app;

CREATE OR REPLACE FUNCTION app_prestador_id() RETURNS uuid
  LANGUAGE sql STABLE AS $$ SELECT NULLIF(current_setting('app.prestador_id', true), '')::uuid $$;

ALTER TABLE "Servicio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Servicio" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "Servicio"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "InstitucionEducacional" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InstitucionEducacional" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "InstitucionEducacional"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "Convenio" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Convenio" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "Convenio"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "Cupo" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Cupo" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "Cupo"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "CupoInstitucion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CupoInstitucion" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "CupoInstitucion"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "Alumno" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Alumno" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "Alumno"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "Practica" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Practica" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "Practica"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "Requisito" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Requisito" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "Requisito"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "DocumentoAlumno" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DocumentoAlumno" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "DocumentoAlumno"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "ActividadPermitida" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ActividadPermitida" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "ActividadPermitida"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "Asistencia" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Asistencia" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "Asistencia"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "CierreAsistencia" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CierreAsistencia" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "CierreAsistencia"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "PautaSupervision" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PautaSupervision" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "PautaSupervision"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "Evaluacion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Evaluacion" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "Evaluacion"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "Notificacion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Notificacion" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "Notificacion"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

ALTER TABLE "EventoAuditoria" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EventoAuditoria" FORCE ROW LEVEL SECURITY;
CREATE POLICY aislamiento_prestador ON "EventoAuditoria"
  USING ("prestadorId" = app_prestador_id())
  WITH CHECK ("prestadorId" = app_prestador_id());

-- Un cierre de asistencia no se modifica una vez hecho (salvo la conformidad de la universidad).
CREATE OR REPLACE FUNCTION cierre_inmutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Un mes cerrado no se puede borrar'; END IF;
  IF (NEW."alumnos", NEW."diasValidados", NEW."horasValidadas", NEW."mes", NEW."institucionId", NEW."cerradoPorId", NEW."cerradoEn")
     IS DISTINCT FROM (OLD."alumnos", OLD."diasValidados", OLD."horasValidadas", OLD."mes", OLD."institucionId", OLD."cerradoPorId", OLD."cerradoEn") THEN
    RAISE EXCEPTION 'Un mes cerrado no se modifica';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cierre_inmutable BEFORE UPDATE OR DELETE ON "CierreAsistencia"
  FOR EACH ROW EXECUTE FUNCTION cierre_inmutable();

-- La auditoría solo se agrega, nunca se edita ni se borra.
REVOKE UPDATE, DELETE ON "EventoAuditoria" FROM cc_app;
