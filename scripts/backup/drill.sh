#!/usr/bin/env bash
# Backup, restore and recovery drill against a disposable PostgreSQL server.
#
#   1. Builds a database from the current migrations and loads the test fixtures.
#   2. Backs it up with backup.sh, including its built-in restore check.
#   3. Decrypts the archive with restore.sh and restores it into a scratch database.
#   4. Rehearses a recovery: builds a second, empty database from the migrations
#      and loads the backed-up rows into it with restore.sh --data-into.
#
# Uses a throwaway encryption key.
#
#   TEST_DATABASE_URL   superuser URL of a local or CI server
#                       (default postgresql://postgres:postgres@127.0.0.1:5432/postgres)
#   DBN_TEST_SUPABASE   set to 1 when that server is the Supabase Postgres image
#                       (scripts/db/supabase-postgres.sh). The dump and the
#                       recovery then run as the non-superuser `postgres` role,
#                       as they would against a hosted project.
#   DRILL_VERIFY_URL    superuser URL of a different disposable server to use
#                       for the scratch restores (default: the same server).
#                       The nightly backup restores into stock PostgreSQL, so
#                       CI points this at one.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "${here}/../.." && pwd)"
# shellcheck source=scripts/backup/lib.sh
source "${here}/lib.sh"

admin_url="${TEST_DATABASE_URL:-postgresql://postgres:postgres@127.0.0.1:5432/postgres}"
verify_url="${DRILL_VERIFY_URL:-${admin_url}}"
assert_disposable "${admin_url}"
assert_disposable "${verify_url}"
require age age-keygen psql pnpm

# The connection the backup and the recovery use: the project's `postgres` role.
if [[ "${DBN_TEST_SUPABASE:-}" == "1" ]]; then
  project_url="$(sed -E 's#://[^:@/]+#://postgres#' <<<"${admin_url}")"
else
  project_url="${admin_url}"
fi

url_for() { sed -E "s#(://[^/]+)/[^?]*#\1/$2#" <<<"$1"; }

source_db="dbn_backup_drill"
recovery_db="dbn_backup_recovery"
work="$(mktemp -d)"
cleanup() {
  psql "${admin_url}" -Xq -c "drop database if exists ${source_db} with (force)" >/dev/null 2>&1 || true
  psql "${admin_url}" -Xq -c "drop database if exists ${recovery_db} with (force)" >/dev/null 2>&1 || true
  rm -rf "${work}"
}
trap cleanup EXIT

# Builds a migrated database and records the migrations the way the Supabase
# CLI does, so the drill also covers the schema-version check.
build_database() {
  (cd "${root}" && TEST_DATABASE_URL="${admin_url}" pnpm --silent --filter @dbn/db run reset "$1" >/dev/null)
  local versions
  versions="$(find "${root}/supabase/migrations" -name '*.sql' -printf '%f\n' | sed -E "s/^([0-9]+)_.*/('\1')/" | paste -sd, -)"
  psql "$(url_for "${admin_url}" "$1")" -Xq -v ON_ERROR_STOP=1 \
    -c "create schema if not exists supabase_migrations" \
    -c "create table if not exists supabase_migrations.schema_migrations (version text primary key)" \
    -c "insert into supabase_migrations.schema_migrations (version) values ${versions} on conflict do nothing" >/dev/null
}

log "Building a migrated database with fixtures"
build_database "${source_db}"
psql "$(url_for "${admin_url}" "${source_db}")" -Xq -v ON_ERROR_STOP=1 \
  -f "${root}/packages/db/tests/support/fixtures.sql" \
  -c "select test_fixtures.seed_world()" \
  -c "drop schema test_fixtures cascade" >/dev/null 2>&1

age-keygen -o "${work}/key.txt" 2>/dev/null
recipient="$(grep -o 'age1[a-z0-9]*' "${work}/key.txt" | head -1)"

archive="$(DATABASE_URL="$(url_for "${project_url}" "${source_db}")" \
  BACKUP_AGE_RECIPIENTS="${recipient}" BACKUP_DIR="${work}/out" \
  BACKUP_LABEL=drill BACKUP_VERIFY_URL="${verify_url}" bash "${here}/backup.sh")"

log "Checking the archive is not readable without the key"
if grep -q "customer@alpha.example" "${archive}"; then
  fail "Customer data is visible in the encrypted archive"
fi

log "Decrypting and restoring into a scratch database"
AGE_IDENTITY_FILE="${work}/key.txt" bash "${here}/restore.sh" "${archive}" --scratch "${verify_url}"

log "Rehearsing recovery: migrations first, then the backed-up rows"
build_database "${recovery_db}"
recovery_admin_url="$(url_for "${admin_url}" "${recovery_db}")"
recover() {
  AGE_IDENTITY_FILE="${work}/key.txt" DBN_RESTORE_REPLACES_DATA=yes \
    bash "${here}/restore.sh" "${archive}" --data-into "$(url_for "${project_url}" "${recovery_db}")"
}

log "Checking that a target on a different schema version is refused"
newest="$(psql "${recovery_admin_url}" -XAtq -c "select max(version) from supabase_migrations.schema_migrations")"
psql "${recovery_admin_url}" -Xq -v ON_ERROR_STOP=1 \
  -c "delete from supabase_migrations.schema_migrations where version = '${newest}'" >/dev/null
if refusal="$(recover 2>&1)"; then
  fail "Recovery went ahead into a database on a different schema version"
fi
grep -q "The backup was taken at migration" <<<"${refusal}" ||
  fail "Recovery was refused for an unexpected reason: ${refusal}"
psql "${recovery_admin_url}" -Xq -v ON_ERROR_STOP=1 \
  -c "insert into supabase_migrations.schema_migrations (version) values ('${newest}')" >/dev/null

recover

# The recovered database must behave, not just hold rows: the triggers on
# auth.users come from the migrations and must have survived the load.
triggers="$(psql "${recovery_admin_url}" -XAtq -c "
  select count(*) from pg_trigger t
   where t.tgrelid = 'auth.users'::regclass and not t.tgisinternal")"
[[ "${triggers}" -ge 1 ]] || fail "The recovered database has no triggers on auth.users"

log "Drill passed"
