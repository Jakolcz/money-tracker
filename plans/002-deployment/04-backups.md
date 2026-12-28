# 002-04 Backups

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

Every night an encrypted dump lands in R2 and old ones disappear. A restore has been done once, by
following the runbook. **No real data goes into the app before this is done.**

## Steps

1. [ ] **Manual:** create a private R2 bucket with a lifecycle rule that deletes objects after 30 days, and
   an API token limited to that bucket → verify: the token cannot list other buckets
2. [ ] Create an `age` key pair on a personal computer. Only the public key goes to the box; the private key
   goes to a password manager → verify: the private key exists in two places, neither of them the box
3. [ ] Write `infra/backup.sh` with `set -euo pipefail`: `pg_dump -Fc` through `docker compose exec -T db`,
   piped to `age`, piped to `rclone rcat` under a dated name
   → verify: with the database stopped the script exits with an error and uploads nothing usable as a backup
4. [ ] Run it nightly from the deploy user's crontab, logging to a file
   → verify: a dump appears after the first night
5. [ ] Write the restore steps in `docs/deploy.md` and follow them into an empty local Postgres 19
   → verify: row counts match production

## Notes

- `rclone rcat` can leave a truncated object if the dump fails halfway. Check the size of the dump, or dump to
  a temporary file first and upload only on success.
- Nothing reports a missing backup yet. Look at the bucket when deploying.
