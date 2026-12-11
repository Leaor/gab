#!/usr/bin/env bash
# Decrypts a backup made by backup.sh and restores it.
#
# Usage:
#   restore.sh <archive.tar.age> --inspect
#       Decrypt and print the manifest. Changes nothing.
#   restore.sh <archive.tar.age> --scratch <superuser-url-of-disposable-server>
#       Restore into a new scratch database on a local or CI server and verify
#       row counts. This is the restore drill. Nothing existing is touched.
#   restore.sh <archive.tar.age> --data-into <url-of-migrated-empty-database>
#       Recovery. Loads the backed-up rows into a database that already has the
#       migrations applied and no user accounts, replacing the rows the
#       migrations seeded. Needs DBN_RESTORE_REPLACES_DATA=yes, and
#       DBN_ALLOW_NONLOCAL_RESTORE=1 for anything that is not a local server.
#
# Recovering production is a decision two partners take together. Follow
# docs/runbooks/backup-and-recovery.md; never point --data-into at a database
# that is in use.
#
# Required environment:
#   AGE_IDENTITY_FILE   path to the age private key (kept offline by the partners)
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/backup/lib.sh
source "${here}/lib.sh"

archive="${1:-}"
mode="${2:-}"
target="${3:-}"

[[ -f "${archive}" ]] || fail "Usage: restore.sh <archive.tar.age> --inspect | --scratch <url> | --data-into <url>"
: "${AGE_IDENTITY_FILE:?AGE_IDENTITY_FILE is required (path to the age private key)}"
require age tar jq sha256sum

if [[ -f "${archive}.sha256" ]]; then
  [[ "$(sha256sum "${archive}" | cut -d' ' -f1)" == "$(cat "${archive}.sha256")" ]] ||
    fail "Checksum mismatch: the archive is corrupt or was altered"
  log "Archive checksum verified"
fi

work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT
umask 077

age --decrypt --identity "${AGE_IDENTITY_FILE}" "${archive}" | tar -C "${work}" -xf -

while IFS= read -r file; do
  [[ -f "${work}/${file}" ]] || fail "${file} is listed in the manifest but missing from the archive"
  expected="$(jq -r --arg f "${file}" '.checksums[$f]' "${work}/manifest.json")"
  [[ "$(sha256sum "${work}/${file}" | cut -d' ' -f1)" == "${expected}" ]] ||
    fail "${file} does not match the checksum in the manifest"
done < <(jq -r '.checksums | keys[]' "${work}/manifest.json")
[[ -f "${work}/auth-schema.dump" ]] || fail "This archive predates format 2 and cannot be restored by this script"
log "Dump checksums match the manifest"

case "${mode}" in
  --inspect)
    jq '.' "${work}/manifest.json"
    ;;
  --scratch)
    [[ -n "${target}" ]] || fail "--scratch needs the superuser URL of a disposable PostgreSQL server"
    require pg_restore psql
    verify_restore "${work}" "${target}"
    ;;
  --data-into)
    [[ -n "${target}" ]] || fail "--data-into needs the URL of a migrated, empty database"
    require pg_restore psql
    restore_data_into "${work}" "${target}"
    ;;
  *)
    fail "Unknown mode '${mode}'. Use --inspect, --scratch <url> or --data-into <url>."
    ;;
esac
