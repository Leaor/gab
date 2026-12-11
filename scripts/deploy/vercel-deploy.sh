#!/usr/bin/env bash
# Builds and deploys one Vercel project from CI.
#
# STATUS: NOT YET RUN against a Vercel account. See docs/SETUP_CHECKLIST.md.
#
# Deploying from CI with a token (rather than Vercel's Git integration) means
# one Vercel seat is enough for both partners and for agents, and nothing reaches
# production without passing CI and the approval gate in deploy.yml.
#
# Usage: vercel-deploy.sh <staging|production>
# Environment: VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID
set -euo pipefail

target="${1:?Usage: vercel-deploy.sh <staging|production>}"
: "${VERCEL_TOKEN:?VERCEL_TOKEN is required}"
: "${VERCEL_ORG_ID:?VERCEL_ORG_ID is required}"
: "${VERCEL_PROJECT_ID:?VERCEL_PROJECT_ID is required}"

case "${target}" in
  production)
    vercel_env=production
    prod_flag=(--prod)
    ;;
  staging)
    vercel_env=preview
    prod_flag=()
    ;;
  *)
    echo "Unknown target: ${target}" >&2
    exit 2
    ;;
esac

run_vercel() {
  pnpm dlx vercel@latest "$@" --token="${VERCEL_TOKEN}"
}

run_vercel pull --yes --environment="${vercel_env}"
run_vercel build "${prod_flag[@]}"
url="$(run_vercel deploy --prebuilt "${prod_flag[@]}")"
echo "Deployed ${target}: ${url}"
if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
  echo "- ${target}: ${url}" >> "${GITHUB_STEP_SUMMARY}"
fi
