# 002-02 Server stack and tunnel

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

`https://money-api.kolacek.dev/api/me` answers 401 from the box, without any open port.

## Steps

1. [ ] Check the box: `free -m`, `docker stats --no-stream`, `df -h` → verify: at least 600 MB of memory
   available. If not, stop and decide on limits first
2. [ ] **Manual:** create a tunnel in the Cloudflare dashboard with the public hostname
   `money-api.kolacek.dev` → `http://api:8080`. Keep its token for step 4
3. [ ] Write `infra/compose.prod.yml` with `name: money-tracker` and three services, all
   `restart: unless-stopped`, no `ports:` anywhere:

   | Service | Image | Memory limit | Notes |
   | --- | --- | --- | --- |
   | `db` | `postgres:19-alpine` | 256 MB | `shared_buffers=64MB`, `max_connections=20`, health check, named volume at `/var/lib/postgresql` |
   | `api` | the GHCR image at `${BACKEND_TAG}` | 256 MB | starts after `db` is healthy |
   | `cloudflared` | `cloudflare/cloudflared`, pinned version | 64 MB | `tunnel --no-autoupdate run`, token from the environment |

   Use top-level `mem_limit`; `deploy.resources` is not meant for plain Compose
   → verify: `docker compose -f infra/compose.prod.yml config` is valid with dummy values
4. [ ] Add `infra/.env.example` with every variable and no values. On the box create
   `/opt/money-tracker/.env` (mode 600) with the real ones → verify: `git status` shows no `.env`
5. [ ] Start it: copy the compose file, then `docker compose pull && docker compose up -d`
   → verify: 401 through Cloudflare; the server's own address does not answer for this app; the other
   containers on the box kept their uptime
6. [ ] Write `docs/deploy.md`: deploy, roll back, read logs, open a `psql` shell
   → verify: deploy an older tag and return to the newer one using only that page

## Notes

- The API exits at the start without `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `CLERK_ISSUER`, `CLERK_JWKS_URL` and
  `CORS_ORIGINS`.
- It needs to reach Clerk, `api.cnb.cz` and `coinmate.io` from inside its container.
- `/q/*` is denied in production. A health check there would need an exception in `application.yaml`.
- Rolling back the image does not roll back the database. Roll back only across versions without a migration.
- Always deploy a specific tag, never `latest`.
