#!/usr/bin/env bash
# Shared helpers for backup.sh and restore.sh.

log() { echo "[backup] $*" >&2; }
fail() { echo "[backup] ERROR: $*" >&2; exit 1; }

require() {
  local tool
  for tool in "$@"; do
    command -v "${tool}" >/dev/null 2>&1 || fail "Missing required tool: ${tool}"
  done
}

# Major version of the client tools on PATH, and of a server.
client_major() { pg_dump --version | grep -oE '[0-9]+' | head -n 1; }
server_major() {
  psql "$1" -XAtq -v ON_ERROR_STOP=1 -c "select current_setting('server_version_num')::int / 10000"
}

# pg_dump refuses a server newer than itself, and a newer pg_dump or pg_restore
# writes settings an older server rejects. So the client tools must be the same
# major version as the server they talk to.
require_matching_client() {
  local url="$1" what="$2" client server
  client="$(client_major)"
  server="$(server_major "${url}")"
  [[ "${client}" == "${server}" ]] ||
    fail "The PostgreSQL client tools on PATH are version ${client} but ${what} is version ${server}. Install version ${server} of the tools and put them first on PATH (scripts/ci/install-postgres-client.sh ${server})."
}

# A backup restores into the PostgreSQL major version it was taken from, or a
# newer one. Never an older one.
require_restorable_into() {
  local dir="$1" url="$2" source target
  require_matching_client "${url}" "the restore target"
  source="$(jq -r '.server_version' "${dir}/manifest.json" | grep -oE '[0-9]+' | head -n 1)"
  target="$(server_major "${url}")"
  ((target >= source)) ||
    fail "The backup was taken from PostgreSQL ${source} and cannot be restored into PostgreSQL ${target}."
}

# Prints a JSON object of exact row counts for every table in the backed-up schemas.
# The list of sign-in tables must stay in step with AUTH_TABLES below.
count_rows() {
  local url="$1"
  psql "${url}" -XAtq -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare
  r record;
  n bigint;
  result jsonb := '{}'::jsonb;
begin
  for r in
    select schemaname, tablename from pg_tables
     where schemaname in ('public', 'private')
        or (schemaname = 'auth' and tablename in
            ('users', 'identities', 'mfa_factors', 'sso_providers', 'sso_domains'))
     order by 1, 2
  loop
    execute format('select count(*) from %I.%I', r.schemaname, r.tablename) into n;
    result := result || jsonb_build_object(r.schemaname || '.' || r.tablename, n);
  end loop;
  perform set_config('dbn.row_counts', result::text, false);
end
$$;
select current_setting('dbn.row_counts');
SQL
}

# Prints the newest migration the Supabase CLI has recorded as applied, or
# nothing when the database was not migrated by the CLI.
last_migration() {
  local url="$1"
  if [[ "$(psql "${url}" -XAtq -v ON_ERROR_STOP=1 -c "select to_regclass('supabase_migrations.schema_migrations') is not null")" == "t" ]]; then
    psql "${url}" -XAtq -v ON_ERROR_STOP=1 -c "select coalesce(max(version), '') from supabase_migrations.schema_migrations"
  fi
}

# Refuses to touch anything that is not obviously a throwaway server.
assert_disposable() {
  local url="$1" host
  host="$(sed -E 's#^[a-z]+://([^@/]*@)?([^:/?]+).*#\2#' <<<"${url}")"
  case "${host}" in
    127.0.0.1 | localhost | postgres) ;;
    *)
      [[ "${DBN_ALLOW_NONLOCAL_RESTORE:-}" == "1" ]] ||
        fail "Refusing to restore into '${host}'. Scratch restores are for local or CI servers only."
      ;;
  esac
}

# The sign-in tables that are backed up. Sessions and tokens are deliberately
# left out: after a recovery everyone signs in again.
AUTH_TABLES="'users', 'identities', 'mfa_factors', 'sso_providers', 'sso_domains'"

# Creates the Supabase API roles on a stock PostgreSQL server. A no-op on Supabase.
ensure_api_roles() {
  local url="$1"
  psql "${url}" -Xq -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare
  r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if not exists (select 1 from pg_roles where rolname = r) then
      execute format('create role %I nologin', r);
    end if;
  end loop;
end
$$;
SQL
}

# Restores the dumps in a directory into an EMPTY database. Grants are skipped,
# so the target only needs the three API roles that the row-level security
# policies name. The order matters:
#   1. the sign-in schema as it was defined on the source, without its triggers
#   2. the sign-in rows (application tables reference auth.users)
#   3. the application schemas with their data
#   4. the triggers on the sign-in tables, last, because they call functions
#      that live in the application schemas
restore_dumps() {
  local dir="$1" url="$2" lists
  lists="$(mktemp -d)"
  local trigger_entry='^[0-9]+; [0-9]+ [0-9]+ TRIGGER '

  pg_restore --list "${dir}/auth-schema.dump" > "${lists}/auth-all"
  grep -vE "${trigger_entry}" "${lists}/auth-all" > "${lists}/auth-structure"
  grep -E "${trigger_entry}" "${lists}/auth-all" > "${lists}/auth-triggers" || true

  pg_restore --dbname="${url}" --no-owner --no-acl --use-list="${lists}/auth-structure" --exit-on-error "${dir}/auth-schema.dump"
  pg_restore --dbname="${url}" --no-owner --data-only --exit-on-error "${dir}/auth.dump"

  # The public schema already exists on the target; skip its CREATE and COMMENT.
  pg_restore --list "${dir}/app.dump" | grep -vE '^[0-9]+; [0-9]+ [0-9]+ (SCHEMA|COMMENT) - (SCHEMA )?public ' > "${lists}/app"
  pg_restore --dbname="${url}" --no-owner --no-acl --use-list="${lists}/app" --exit-on-error "${dir}/app.dump"

  if [[ -s "${lists}/auth-triggers" ]]; then
    pg_restore --dbname="${url}" --no-owner --no-acl --use-list="${lists}/auth-triggers" --exit-on-error "${dir}/auth-schema.dump"
  fi
  rm -rf "${lists}"
}

# Fails unless the row counts in a database match the manifest.
check_row_counts() {
  local dir="$1" url="$2" expected actual
  expected="$(jq -S '.row_counts' "${dir}/manifest.json")"
  actual="$(count_rows "${url}" | jq -S '.')"
  if [[ "${expected}" != "${actual}" ]]; then
    diff <(echo "${expected}") <(echo "${actual}") >&2 || true
    fail "Restored row counts do not match the source database"
  fi
  log "Row counts match the manifest: $(jq 'length' <<<"${actual}") tables, $(jq '[.[]] | add' <<<"${actual}") rows"
}

# Restores the dumps into a fresh scratch database on a disposable server and
# checks every table's row count against the manifest. The scratch server must
# be the same PostgreSQL major version as the source, or newer.
verify_restore() {
  local dir="$1" admin_url="$2"
  local scratch="dbn_restore_check_$$" scratch_url
  assert_disposable "${admin_url}"
  require_restorable_into "${dir}" "${admin_url}"

  scratch_url="$(sed -E "s#(://[^/]+)/[^?]*#\1/${scratch}#" <<<"${admin_url}")"
  psql "${admin_url}" -Xq -v ON_ERROR_STOP=1 -c "drop database if exists ${scratch} with (force)" 2>/dev/null
  psql "${admin_url}" -Xq -v ON_ERROR_STOP=1 -c "create database ${scratch}"
  # shellcheck disable=SC2064
  trap "psql '${admin_url}' -Xq -c 'drop database if exists ${scratch} with (force)' >/dev/null 2>&1 || true; rm -rf '${dir}'" EXIT

  ensure_api_roles "${scratch_url}"
  restore_dumps "${dir}" "${scratch_url}"
  check_row_counts "${dir}" "${scratch_url}"
  log "Restore check passed"
}

# Recovery: loads the backed-up rows into a database that already has the
# schema, which is how a Supabase project is rebuilt: create the project, apply
# the migrations from the repository, then load the data with this function.
#
# The schema comes from the migrations, so everything they create outside the
# application schemas (such as the triggers on auth.users) is present. Rows the
# migrations seeded are replaced by the backed-up rows. Triggers and foreign-key
# checks are switched off for the load with session_replication_role, which the
# `postgres` role of a Supabase project is allowed to set.
restore_data_into() {
  local dir="$1" url="$2" missing users tables
  assert_disposable "${url}"
  [[ "${DBN_RESTORE_REPLACES_DATA:-}" == "yes" ]] ||
    fail "This replaces every row in the target's application tables. Set DBN_RESTORE_REPLACES_DATA=yes to go ahead."
  require_restorable_into "${dir}" "${url}"

  missing="$(jq -r '.row_counts | keys[]' "${dir}/manifest.json" | while IFS= read -r table; do
    [[ "$(psql "${url}" -XAtq -v ON_ERROR_STOP=1 -c "select to_regclass('${table}') is not null")" == "t" ]] || echo "${table}"
  done)"
  [[ -z "${missing}" ]] ||
    fail "The target is missing tables from the backup. Apply the migrations first. Missing: $(tr '\n' ' ' <<<"${missing}")"

  # Rows only fit the schema they were taken from.
  local expected_migration actual_migration
  expected_migration="$(jq -r '.last_migration // empty' "${dir}/manifest.json")"
  actual_migration="$(last_migration "${url}")"
  if [[ -n "${expected_migration}" && "${expected_migration}" != "${actual_migration}" ]]; then
    fail "The backup was taken at migration ${expected_migration}; the target is at ${actual_migration:-none}. Apply the migrations up to ${expected_migration} and no further, load the data, then apply the rest."
  fi

  users="$(psql "${url}" -XAtq -v ON_ERROR_STOP=1 -c "select count(*) from auth.users")"
  [[ "${users}" == "0" ]] ||
    fail "The target already has ${users} user account(s). Recover into a new, empty project."

  tables="$(psql "${url}" -XAtq -v ON_ERROR_STOP=1 -c "
    select string_agg(format('%I.%I', schemaname, tablename), ', ')
      from pg_tables where schemaname in ('public', 'private')")"

  # One session and one transaction: either every row is loaded or nothing
  # changes. The setting has to be SET inside the session; Supabase refuses it
  # as a connection option.
  log "Replacing application rows and loading sign-in rows"
  {
    echo "set session_replication_role = replica;"
    echo "truncate table ${tables};"
    pg_restore --no-owner --data-only --file=- "${dir}/auth.dump"
    pg_restore --no-owner --data-only --file=- "${dir}/app.dump"
  } | psql "${url}" -Xq -v ON_ERROR_STOP=1 --single-transaction >/dev/null

  check_row_counts "${dir}" "${url}"
  log "Data restored. Sign in, check a business and a lead, then issue a new intake token."
}
