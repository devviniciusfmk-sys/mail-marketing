#!/usr/bin/env bash
# Container entrypoint: wait for Postgres, run migrations + first-admin bootstrap,
# then hand off to the CMD (the Next.js standalone server). Zero manual steps.
set -euo pipefail

# Compose waits for the healthy app before starting its worker. Bootstrap once,
# in the app container, so concurrent seeds cannot race or reset SMTP settings.
if [[ "${1:-}" == "npm" && "${2:-}" == "run" && "${3:-}" == "worker" ]]; then
  exec "$@"
fi

echo "[entrypoint] applying migrations (prisma migrate deploy)..."
npx prisma migrate deploy

echo "[entrypoint] seeding / bootstrapping first admin + SMTP settings..."
# Seed is idempotent: creates the admin from ADMIN_EMAIL/ADMIN_PASSWORD only if no
# users exist, and upserts smtp_settings from SMTP_* env. Implemented by a worker.
npm run db:seed

echo "[entrypoint] starting: $*"
exec "$@"
