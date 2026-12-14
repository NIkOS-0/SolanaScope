#!/bin/sh
set -e

if [ -n "$DATABASE_URL" ] && [ "${RUN_MIGRATIONS:-1}" = "1" ]; then
  echo "[entrypoint] applying database migrations"
  alembic upgrade head
fi

exec "$@"
