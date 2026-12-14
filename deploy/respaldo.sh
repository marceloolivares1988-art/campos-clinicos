#!/bin/sh
# Respaldo diario de la base y de los documentos. Guarda 14 días.
set -eu
while true; do
  f=$(date +%Y-%m-%d_%H%M)
  pg_dump -Fc -h db -U "$POSTGRES_USER" "$POSTGRES_DB" > "/respaldos/base_$f.dump"
  tar -czf "/respaldos/archivos_$f.tar.gz" -C /datos almacenamiento
  find /respaldos -type f -mtime +14 -delete
  echo "respaldo $f listo"
  sleep 86400
done
