#!/usr/bin/env bash
# Project memory (the Markdown files Claude and the partners read every session)
# must never contain credentials or customer personal information. This check
# looks for the obvious shapes of both. It is a tripwire, not a guarantee.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${root}"

mapfile -t files < <(
  {
    ls ./*.md 2>/dev/null
    find docs .claude -type f \( -name '*.md' -o -name '*.json' \) 2>/dev/null
  } | sort -u
)

status=0
report() {
  echo "::error file=$1::$2"
  status=1
}

for file in "${files[@]}"; do
  [[ -f "${file}" ]] || continue

  # Credential shapes: provider key prefixes, JWTs, private keys, connection strings with passwords.
  if grep -nE '(sk-ant-[A-Za-z0-9_-]{20,}|sk_live_[A-Za-z0-9]{16,}|re_[A-Za-z0-9]{20,}_[A-Za-z0-9]{10,}|sbp_[a-f0-9]{30,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.|-----BEGIN [A-Z ]*PRIVATE KEY-----|AGE-SECRET-KEY-1[A-Z0-9]{20,})' "${file}" >/dev/null; then
    report "${file}" "Looks like a credential. Secrets belong in the hosting platform's secret store, never in the repository."
  fi
  if grep -nE 'postgres(ql)?://[^:/@[:space:]]+:[^@[:space:]<>$]{6,}@[^[:space:]]*(supabase|pooler|amazonaws|neon)' "${file}" >/dev/null; then
    report "${file}" "Looks like a database connection string with a password."
  fi

  # Customer personal information: real-looking phone numbers and personal email addresses.
  # Documentation examples must use 555-01xx numbers and example domains.
  # A number inside a longer run of digits (a migration timestamp, an id) is not a phone number.
  if grep -nE '(^|[^0-9A-Za-z_/.-])(\+?1[ .-]?)?\(?[2-9][0-9]{2}\)?[ .-]?[2-9][0-9]{2}[ .-]?[0-9]{4}($|[^0-9])' "${file}" |
    grep -vE '555[ .-]?01[0-9]{2}' >/dev/null; then
    report "${file}" "Contains a phone number that is not a 555-01xx example. Customer contact details never go in project memory."
  fi
  if grep -noE '[A-Za-z0-9._%+-]+@(gmail|yahoo|hotmail|outlook|icloud|live|rogers|bell|sympatico)\.[a-z.]+' "${file}" >/dev/null; then
    report "${file}" "Contains a personal email address. Customer contact details never go in project memory."
  fi
done

if [[ ${status} -eq 0 ]]; then
  echo "Checked ${#files[@]} file(s): no credentials or customer contact details found."
fi
exit ${status}
