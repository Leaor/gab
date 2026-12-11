#!/usr/bin/env bash
# Installs the PostgreSQL client tools of one major version on a Debian or
# Ubuntu CI runner and puts them first on PATH for later steps.
#
# pg_dump refuses to dump a server newer than itself, so backup jobs install
# the client that matches the database they read.
#
# Usage: install-postgres-client.sh <major>
set -euo pipefail

major="${1:?Usage: install-postgres-client.sh <major>}"
codename="$(. /etc/os-release && echo "${VERSION_CODENAME}")"
key=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc

sudo install -d "$(dirname "${key}")"
sudo curl -fsSL -o "${key}" https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=${key}] https://apt.postgresql.org/pub/repos/apt ${codename}-pgdg main" |
  sudo tee /etc/apt/sources.list.d/pgdg.list >/dev/null
sudo apt-get update -qq
sudo apt-get install -y -qq "postgresql-client-${major}"

bin="/usr/lib/postgresql/${major}/bin"
if [[ -n "${GITHUB_PATH:-}" ]]; then
  echo "${bin}" >> "${GITHUB_PATH}"
fi
"${bin}/pg_dump" --version
