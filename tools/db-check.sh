#!/usr/bin/env bash
# Runs the database check from checks/README.md on a throwaway Postgres database.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${1:-clip_test}
dropdb --if-exists "$DB"; createdb "$DB"
psql -d "$DB" -q -f checks/supabase_stubs.sql
for f in database/migrations/*.sql; do psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$f"; done
psql -d "$DB" -v ON_ERROR_STOP=1 -f checks/scenario.sql
psql -d "$DB" -v ON_ERROR_STOP=1 -f checks/guards.sql
psql -d "$DB" -v ON_ERROR_STOP=1 -f checks/moderation.sql
psql -d "$DB" -v ON_ERROR_STOP=1 -f checks/views.sql
psql -d "$DB" -v ON_ERROR_STOP=1 -f checks/replies.sql
psql -d "$DB" -v ON_ERROR_STOP=1 -f checks/messages.sql
psql -d "$DB" -v ON_ERROR_STOP=1 -f checks/deletes.sql
echo "Database check passed."
