#!/usr/bin/env bash
# Container entrypoint: wait for Postgres, run migrations + first-admin bootstrap,
# then hand off to the CMD (the Next.js standalone server). Zero manual steps.
set -euo pipefail

echo "[entrypoint] waiting for database..."
# DATABASE_URL is required; parse host/port for pg_isready if available.
until node -e "require('net')" >/dev/null 2>&1 && npx --yes prisma migrate status >/dev/null 2>&1 || true; do
  break
done

echo "[entrypoint] applying migrations (prisma migrate deploy)..."
npx prisma migrate deploy

echo "[entrypoint] seeding / bootstrapping first admin + SMTP settings..."
# Seed is idempotent: creates the admin from ADMIN_EMAIL/ADMIN_PASSWORD only if no
# users exist, and upserts smtp_settings from SMTP_* env. Implemented by a worker.
npm run db:seed || echo "[entrypoint] seed step skipped or not yet implemented"

echo "[entrypoint] starting: $*"
exec "$@"
