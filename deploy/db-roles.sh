#!/bin/sh
# Lo ejecuta Postgres la primera vez que arranca: crea el rol de la aplicación (sin ser dueño de las tablas).
set -eu
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<SQL
DO \$\$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cc_app') THEN
    CREATE ROLE cc_app LOGIN PASSWORD '${CC_APP_PASSWORD}';
  ELSE
    ALTER ROLE cc_app PASSWORD '${CC_APP_PASSWORD}';
  END IF;
END \$\$;
SQL
