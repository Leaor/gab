#!/usr/bin/env bash
# Starts the real Supabase Postgres image with the real Supabase Auth schema, so
# the migrations and the database test suite can run against what production
# runs, not only against the shim.
#
# Usage: supabase-postgres.sh start|stop|status
#
# After "start":
#   TEST_DATABASE_URL=postgresql://supabase_admin:postgres@127.0.0.1:54322/postgres \
#   DBN_TEST_SUPABASE=1 pnpm db:test
#
# Local and CI use only. The password below protects nothing: the container is
# disposable and listens on localhost.
set -euo pipefail

POSTGRES_IMAGE="${SUPABASE_POSTGRES_IMAGE:-supabase/postgres:17.12.0.006}"
AUTH_IMAGE="${SUPABASE_AUTH_IMAGE:-supabase/gotrue:v2.199.0}"
NAME="${SUPABASE_POSTGRES_CONTAINER:-dbn-supabase-postgres}"
PORT="${SUPABASE_POSTGRES_PORT:-54322}"
PASSWORD=postgres

sql() {
  docker exec -i -e PGPASSWORD="${PASSWORD}" "${NAME}" \
    psql -h 127.0.0.1 -U supabase_admin -d "${2:-postgres}" -XAtq -v ON_ERROR_STOP=1 -c "$1"
}

wait_ready() {
  for _ in $(seq 1 60); do
    if sql "select 1" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done
  echo "Supabase Postgres did not become ready" >&2
  docker logs --tail 30 "${NAME}" >&2 || true
  return 1
}

case "${1:-}" in
  start)
    docker rm -f "${NAME}" >/dev/null 2>&1 || true
    docker run -d --name "${NAME}" -e POSTGRES_PASSWORD="${PASSWORD}" \
      -p "127.0.0.1:${PORT}:5432" "${POSTGRES_IMAGE}" >/dev/null
    wait_ready

    # The image ships only a stub of the auth schema. Supabase Auth's own
    # migrations create the rest (auth.jwt(), MFA tables and so on).
    docker run --rm --network "container:${NAME}" \
      -e GOTRUE_DB_DRIVER=postgres \
      -e DATABASE_URL="postgres://supabase_auth_admin:${PASSWORD}@127.0.0.1:5432/postgres" \
      -e GOTRUE_SITE_URL=http://localhost:3000 \
      -e API_EXTERNAL_URL=http://localhost:9999 \
      -e GOTRUE_JWT_SECRET=local-only-not-a-secret-0123456789abcdef \
      "${AUTH_IMAGE}" auth migrate >"${TMPDIR:-/tmp}/dbn-auth-migrate.log" 2>&1 || {
      echo "Supabase Auth migrations failed:" >&2
      tail -20 "${TMPDIR:-/tmp}/dbn-auth-migrate.log" >&2
      exit 1
    }

    # The test suite clones the "postgres" database, which PostgreSQL only
    # allows while nothing else is connected to it. Point the pg_cron and pg_net
    # background workers at a database of their own.
    sql "create database dbn_workers"
    sql "alter system set cron.database_name = 'dbn_workers'"
    sql "alter system set pg_net.database_name = 'dbn_workers'"
    docker restart "${NAME}" >/dev/null
    wait_ready

    echo "Supabase Postgres is ready on 127.0.0.1:${PORT}"
    sql "select 'auth schema: ' || count(*) || ' tables' from pg_tables where schemaname = 'auth'"
    ;;
  stop)
    docker rm -f "${NAME}" >/dev/null 2>&1 || true
    echo "Stopped"
    ;;
  status)
    docker ps --filter "name=${NAME}" --format '{{.Names}} {{.Status}}'
    ;;
  *)
    echo "Usage: $0 start|stop|status" >&2
    exit 2
    ;;
esac
