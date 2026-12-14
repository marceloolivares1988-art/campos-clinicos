# Campos Clínicos · CleverSalud

Módulo de Coordinación Docente y Gestión de Campos Clínicos, con la evidencia que pide la pauta de acreditación **DP 4.2**.

Es **multitenant**: cada prestador (clínica, hospital o centro médico) tiene sus datos separados y **nada se comparte** entre prestadores. Si un alumno rota en dos, la institución lo registra en cada uno.

## Tecnología

- Next.js 15 (App Router, Server Actions) + TypeScript
- PostgreSQL 16 + Prisma 6
- Aislamiento por prestador con **Row Level Security** de PostgreSQL

## Cómo se separan los datos

- Toda tabla con datos de un prestador tiene `prestadorId` y una política RLS (`prisma/migrations/*_rls`).
- La aplicación se conecta con el rol `cc_app`, que **no** es dueño de las tablas, y las tablas usan `FORCE ROW LEVEL SECURITY`.
- Todo acceso a esas tablas pasa por `conPrestador(prestadorId, tx => …)` (`src/lib/db.ts`), que fija `app.prestador_id` solo para esa transacción. Sin ese valor, la base no devuelve ni acepta filas.
- La auditoría solo se agrega (no se edita ni se borra) y un mes de asistencia cerrado no se puede modificar.
- `npm run test:rls` prueba todo lo anterior contra la base.

## Roles

| Rol | Ve |
|---|---|
| Calidad / encargado RAD | Todo el módulo de su prestador y la configuración de usuarios |
| Jefe de servicio | Alumnos, asistencia, supervisión |
| Servicio de destino | Alumnos (revisión de documentos) |
| Institución educacional | Portal: sus alumnos, inscripción, asistencia |
| Alumno o médico en práctica | Marcar asistencia y su ficha |
| Dirección o gerencia | Solo lectura de reportes y dashboards |
| Admin Ranvi | Administración de la plataforma (crear prestadores) |

Una persona puede tener roles en varios prestadores y cambia entre ellos desde la barra lateral.

## Puesta en marcha local

```bash
npm install
cp .env.example .env       # completa las dos conexiones
npx prisma migrate deploy  # con DATABASE_URL apuntando al rol dueño (ver abajo)
npm run db:seed            # datos de ejemplo de 4 clínicas
npm run test:rls
npm run dev
```

Las migraciones se corren con el rol dueño: `DATABASE_URL=$DIRECT_URL npx prisma migrate deploy`. La migración RLS crea el rol `cc_app` si no existe (el rol dueño necesita permiso `CREATEROLE`, o créalo antes a mano).

### Usuarios de ejemplo (solo desarrollo, clave `demo1234`)

- `admin@ranvi.demo` — Admin Ranvi
- `calidad@penuelas.demo`, `jefe@…`, `servicio@…`, `universidad@…`, `alumno@…`, `direccion@…` — un usuario por rol en cada clínica (`penuelas`, `rancagua`, `machali`, `barnechea`)
- `calidad@red.demo` — Calidad en dos clínicas, para probar el cambio de prestador

## Fases

1. **Base (lista):** inicio de sesión, roles, multitenant, selector de prestador, Admin Ranvi, usuarios del prestador.
2. **Alumnos e instituciones (lista):** convenios, cupos, requisitos, portal de la institución (inscribir y subir documentos), revisión de documentos, habilitación automática, ficha y línea de tiempo del alumno.
3. **Asistencia y supervisión (lista):** QR fijo por servicio (renovable), marcaje con foto desde el teléfono, validación diaria del jefe, pautas versionadas, evaluaciones con PDF firmado (usuario, rol, fecha y hora), cierre mensual por institución con lista en PDF, conformidad de la universidad.
4. **DP 4.2, alertas y dashboards (lista):** actividades permitidas por carrera y nivel, reporte de cumplimiento por punto de verificación (EM 1 a 4, umbral 75 %) con PDF para la visita, alertas por correo con plantillas editables, vista previa, prueba e historial, correos de los flujos (invitaciones, documentos, cierres, recordatorio de asistencia a las 20:00), dashboards de arrastrar campos con panel personal, "Presentar" por gráfico y "Hacer presentación" de 9 láminas.

### Tarea programada y correo

Las alertas y la cola de correos se procesan llamando cada 10 a 15 minutos a `/api/cron` con el encabezado `Authorization: Bearer $CRON_SECRET`. Cada alerta decide si toca según su "Cuándo se envía" y no se repite el mismo día (o la misma semana o mes en los resúmenes). El correo sale por SMTP (`SMTP_URL`, `MAIL_FROM`); sin esa configuración todo se calcula y queda en el historial como "sin servicio de correo". Ver `.env.example`.
5. **Admin Ranvi y producción (lista, rama `ranvi`):** editar, suspender y reactivar prestadores; ver uso, cumplimiento DP 4.2 y últimos movimientos de cada uno; dar acceso a Calidad o Dirección; clave temporal para quien no puede entrar. Cambio de clave obligatorio al entrar con clave temporal, recuperación de clave por correo (enlace de un uso, 1 hora), bloqueo de 15 minutos tras 5 intentos fallidos. Docker, HTTPS automático, respaldos diarios, tarea programada y encabezados de seguridad.

## Puesta en producción

Requisitos: un servidor Linux con Docker (2 GB de RAM bastan para empezar), un dominio con su DNS apuntando al servidor (también `*.dominio`) y una casilla SMTP para enviar correos.

1. Clona el repositorio en la rama `ranvi` y copia `.env.produccion.example` como `.env`; completa el dominio, las claves (genéralas con `openssl rand -base64 24`) y el SMTP.
2. `docker compose up -d --build`. Esto crea la base, aplica las migraciones (tablas, aislamiento por prestador y permisos), levanta la aplicación con HTTPS (Caddy + Let's Encrypt), la tarea programada cada 10 minutos y el respaldo diario en `./respaldos` (se guardan 14 días).
3. Crea la primera cuenta de Admin Ranvi:
   `docker compose run --rm migrar npx tsx scripts/crear-admin.ts correo@ranvi.cl "Nombre Apellido"`
   Muestra una clave temporal que se cambia al entrar.
4. Entra a `https://dominio/admin`, crea cada prestador y su persona de Calidad: le llega la invitación por correo.

No cargues los datos de ejemplo (`db:seed`) en producción. Para restaurar un respaldo: `pg_restore -h db -U cc -d campos --clean base_FECHA.dump` y descomprimir `archivos_FECHA.tar.gz` en el volumen de archivos. El estado del sistema se consulta en `/api/salud`.

## Documentos

Los archivos se guardan en `STORAGE_DIR` (por defecto `./almacenamiento`), cada uno bajo la carpeta de su prestador. Solo se descargan por `/archivos/...`, que revisa los mismos permisos que la ficha. Un documento nunca se borra: al corregirlo se crea una nueva versión. En producción se cambia el disco por un bucket en `src/lib/archivos.ts`.
