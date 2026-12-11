#!/usr/bin/env bash
# Creates an encrypted backup of the platform database.
#
# Contents of the backup (a tar archive encrypted with age):
#   app.dump          schema and data of the application schemas (public, authz, private)
#   auth-schema.dump  definition of the Supabase auth schema as it was at backup time
#   auth.dump         rows of the sign-in tables (users, identities, MFA factors, SSO)
#   manifest.json     when, from where, PostgreSQL version, row counts and checksums
#
# The archive is encrypted to one or more age public keys. The matching private
# keys are held offline by the partners, so a leaked backup or a compromised CI
# runner cannot read customer data.
#
# Required environment:
#   DATABASE_URL            connection string of the database to back up
#   BACKUP_AGE_RECIPIENTS   age public keys, separated by commas, spaces or newlines
# Optional:
#   BACKUP_DIR              output directory (default: ./backups)
#   BACKUP_LABEL            label in the file name, e.g. production (default: local)
#   BACKUP_VERIFY_URL       superuser URL of a DISPOSABLE PostgreSQL server of the
#                           same major version. When set, the dumps are restored
#                           there and row counts are compared before the archive
#                           is encrypted.
#   BACKUP_S3_BUCKET        upload target (S3-compatible, e.g. Cloudflare R2)
#   BACKUP_S3_ENDPOINT      endpoint URL for non-AWS providers
#   AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY   credentials for the upload
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/backup/lib.sh
source "${here}/lib.sh"

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_AGE_RECIPIENTS:?BACKUP_AGE_RECIPIENTS is required (age public keys)}"

require pg_dump pg_restore psql age tar sha256sum jq
require_matching_client "${DATABASE_URL}" "the database"

out_dir="${BACKUP_DIR:-./backups}"
label="${BACKUP_LABEL:-local}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
name="dbn-${label}-${stamp}"
work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT
umask 077
mkdir -p "${out_dir}"

log "Dumping application schemas"
pg_dump "${DATABASE_URL}" --format=custom --no-owner \
  --schema=public --schema=authz --schema=private \
  --file="${work}/app.dump"

log "Dumping auth data"
auth_tables=()
while IFS= read -r table; do
  auth_tables+=("--table=auth.${table}")
done < <(psql "${DATABASE_URL}" -XAtq -c "
  select tablename from pg_tables
   where schemaname = 'auth'
     and tablename in (${AUTH_TABLES})
   order by 1")
if [[ ${#auth_tables[@]} -eq 0 ]]; then
  fail "No auth tables found: is this a Supabase database?"
fi
pg_dump "${DATABASE_URL}" --format=custom --no-owner --data-only "${auth_tables[@]}" \
  --file="${work}/auth.dump"
pg_dump "${DATABASE_URL}" --format=custom --no-owner --no-acl --schema-only --schema=auth \
  --file="${work}/auth-schema.dump"

log "Recording row counts"
row_counts="$(count_rows "${DATABASE_URL}")"
last_migration="$(last_migration "${DATABASE_URL}")"

jq -n \
  --arg name "${name}" \
  --arg created_at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --arg label "${label}" \
  --arg git_sha "${GITHUB_SHA:-$(git -C "${here}" rev-parse HEAD 2>/dev/null || echo unknown)}" \
  --arg server_version "$(psql "${DATABASE_URL}" -XAtq -c 'show server_version')" \
  --arg client_version "$(pg_dump --version)" \
  --arg app_sha256 "$(sha256sum "${work}/app.dump" | cut -d' ' -f1)" \
  --arg auth_sha256 "$(sha256sum "${work}/auth.dump" | cut -d' ' -f1)" \
  --arg auth_schema_sha256 "$(sha256sum "${work}/auth-schema.dump" | cut -d' ' -f1)" \
  --argjson row_counts "${row_counts}" \
  --arg last_migration "${last_migration}" \
  '{format: 2, name: $name, created_at: $created_at, label: $label, git_sha: $git_sha,
    server_version: $server_version,
    client_version: $client_version,
    last_migration: (if $last_migration == "" then null else $last_migration end),
    checksums: {"app.dump": $app_sha256, "auth.dump": $auth_sha256,
                "auth-schema.dump": $auth_schema_sha256},
    row_counts: $row_counts}' > "${work}/manifest.json"

if [[ -n "${BACKUP_VERIFY_URL:-}" ]]; then
  log "Verifying the backup by restoring it into a scratch database"
  verify_restore "${work}" "${BACKUP_VERIFY_URL}"
else
  log "BACKUP_VERIFY_URL not set: skipping the restore check"
fi

log "Encrypting"
recipient_args=()
while IFS= read -r recipient; do
  [[ -n "${recipient}" ]] && recipient_args+=("--recipient" "${recipient}")
done < <(tr ', ' '\n\n' <<<"${BACKUP_AGE_RECIPIENTS}")
[[ ${#recipient_args[@]} -gt 0 ]] || fail "No age recipients given"

archive="${out_dir}/${name}.tar.age"
tar -C "${work}" -cf - app.dump auth.dump auth-schema.dump manifest.json | age "${recipient_args[@]}" --output "${archive}"
sha256sum "${archive}" | cut -d' ' -f1 > "${archive}.sha256"
log "Wrote ${archive} ($(du -h "${archive}" | cut -f1))"

if [[ -n "${BACKUP_S3_BUCKET:-}" ]]; then
  require aws
  endpoint_args=()
  [[ -n "${BACKUP_S3_ENDPOINT:-}" ]] && endpoint_args=("--endpoint-url" "${BACKUP_S3_ENDPOINT}")
  log "Uploading to s3://${BACKUP_S3_BUCKET}/${label}/"
  aws s3 cp "${endpoint_args[@]}" "${archive}" "s3://${BACKUP_S3_BUCKET}/${label}/${name}.tar.age" --only-show-errors
  aws s3 cp "${endpoint_args[@]}" "${archive}.sha256" "s3://${BACKUP_S3_BUCKET}/${label}/${name}.tar.age.sha256" --only-show-errors
  log "Upload complete"
fi

echo "${archive}"
