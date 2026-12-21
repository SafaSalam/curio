#!/usr/bin/env bash
# Recreate a scratch Postgres database, apply the Supabase auth stub,
# all migrations and the generated seed, then run the database test suite.
#   CURIO_TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/curio_test scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."
URL="${CURIO_TEST_DATABASE_URL:-postgres://postgres:postgres@localhost:5432/curio_test}"
ADMIN_URL="${URL%/*}/postgres"
DB="${URL##*/}"
psql "$ADMIN_URL" -qX -v ON_ERROR_STOP=1 -c "drop database if exists \"$DB\" with (force);" -c "create database \"$DB\";"
psql "$URL" -qX -v ON_ERROR_STOP=1 -c "create extension if not exists pgcrypto;" -f supabase/tests/stub_auth.sql
for f in supabase/migrations/*.sql; do
  echo "→ $f"
  psql "$URL" -qX -v ON_ERROR_STOP=1 -f "$f"
done
if [ -f supabase/seed/seed.sql ]; then
  echo "→ supabase/seed/seed.sql"
  psql "$URL" -qX -v ON_ERROR_STOP=1 -f supabase/seed/seed.sql
fi
CURIO_TEST_DATABASE_URL="$URL" pnpm --filter @curio/database exec vitest run test/db
