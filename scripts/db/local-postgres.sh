#!/usr/bin/env bash
# Starts the PostgreSQL server that ships in Claude Code cloud containers (and
# most Debian/Ubuntu machines) and makes it reachable for the database tests at
# postgresql://postgres:postgres@127.0.0.1:5432/postgres
#
# This server holds throwaway test data only. Never point it at real data.
set -euo pipefail

command="${1:-start}"
version="$(pg_lsclusters -h 2>/dev/null | awk 'NR==1 {print $1}')"
cluster="$(pg_lsclusters -h 2>/dev/null | awk 'NR==1 {print $2}')"

if [[ -z "${version}" ]]; then
  echo "No local PostgreSQL cluster found. Install PostgreSQL 15+ or set TEST_DATABASE_URL." >&2
  exit 1
fi

run_as_postgres() {
  if [[ "$(id -u)" -eq 0 ]]; then
    su postgres -c "$1"
  else
    sudo -u postgres bash -c "$1"
  fi
}

case "${command}" in
  start)
    if ! pg_lsclusters -h | awk '{print $4}' | grep -q online; then
      pg_ctlcluster "${version}" "${cluster}" start
    fi
    for _ in $(seq 1 20); do
      pg_isready -q -h 127.0.0.1 -p 5432 && break
      sleep 0.5
    done
    run_as_postgres "psql -qAtc \"alter user postgres password 'postgres'\""
    echo "PostgreSQL ${version} is ready at postgresql://postgres:postgres@127.0.0.1:5432/postgres"
    ;;
  stop)
    pg_ctlcluster "${version}" "${cluster}" stop
    ;;
  status)
    pg_lsclusters
    ;;
  *)
    echo "Usage: $0 {start|stop|status}" >&2
    exit 2
    ;;
esac
