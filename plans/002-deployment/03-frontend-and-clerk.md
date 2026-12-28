# 002-03 Production sign-in and frontend

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

An approved person signs in at `https://money.kolacek.dev` and sees their id from the API. Anyone else gets
only the waitlist.

## Steps

1. [ ] **Manual:** create the production instance of the Clerk app for `money.kolacek.dev`. Add the DNS records
   it asks for in Cloudflare as **DNS only**, not proxied → verify: Clerk reports the domain as ready
2. [ ] **Manual:** production needs its own Google OAuth client; create it and enter it in Clerk. Repeat the
   settings from 001-03 (Google and e-mail code, no passwords, waitlist, users cannot delete their account)
   → verify: Google sign-in works on the production instance
3. [ ] Put the production `CLERK_ISSUER`, `CLERK_JWKS_URL` and `CORS_ORIGINS=https://money.kolacek.dev` in the
   box's `.env` and restart `api` → verify: a development token is rejected with 401
4. [ ] Add `frontend/wrangler.jsonc`: static assets from `dist`, `not_found_handling:
   "single-page-application"`, no Worker script → verify: `wrangler dev` serves `/portfolio` after a reload
5. [ ] Add `frontend/public/_headers`: `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`,
   `X-Content-Type-Options: nosniff` → verify: visible with `curl -I`
6. [ ] **Manual:** connect the repo in Workers Builds: root `frontend`, build `npm run build`, deploy
   `npx wrangler deploy`, build variables `VITE_API_BASE_URL` and `VITE_CLERK_PUBLISHABLE_KEY`, custom
   domain `money.kolacek.dev` → verify: a push to `main` deploys
7. [ ] **Manual:** make Clerk send people back to the app. In development an accepted invitation ended on Clerk's
   own page, signed in there but not in the app → verify: a newly invited person ends up in the app
8. [ ] Try it as a stranger and as an approved user, on a phone too → verify: the goal above holds

## Notes

- Values starting with `VITE_` end up in the public JavaScript. The Clerk **secret** key is not used anywhere.
