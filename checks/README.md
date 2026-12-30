# Database tests

Runs every migration on a throwaway Postgres 16 and plays through a full scenario
(sign-up, publishing, the 30-second limit, engagement, reporting, removal, appeal, analytics).

```bash
createdb clip_test
psql -d clip_test -f checks/supabase_stubs.sql
for f in database/migrations/*.sql; do psql -d clip_test -v ON_ERROR_STOP=1 -f "$f"; done
psql -d clip_test -f checks/scenario.sql
psql -d clip_test -f checks/guards.sql      # fake counts and suspended accounts
psql -d clip_test -f checks/moderation.sql  # reports, removals and appeals
psql -d clip_test -f checks/views.sql       # limits on views and shares
psql -d clip_test -f checks/replies.sql     # replies to comments (run after views.sql)
psql -d clip_test -f checks/messages.sql    # direct messages and blocking
psql -d clip_test -f checks/deletes.sql   # who can delete clips and comments
```

Lines marked `-- expect error` should print an error: those are the security rules working.
