# 001-03 Sign-in on the backend

- **Status:** Done
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

`GET /api/me` returns the caller's user id for a valid Clerk token, and 401 without one.

## Steps

1. [x] **Manual:** create a new Clerk application "money-tracker", separate from any other. Enable Google
   and e-mail code, disable passwords, switch sign-up to waitlist mode
   → verify: a new address can only join the waitlist
2. [x] Add `quarkus-smallrye-jwt` and the test dependencies `quarkus-test-security` and
   `quarkus-test-security-jwt`. Configure `mp.jwt.verify.issuer` and `mp.jwt.verify.publickey.location`
   from `CLERK_ISSUER` and `CLERK_JWKS_URL`, with the development instance as the default for `%dev` and
   `%test` and no default for `%prod` → verify: production refuses to start without them
3. [x] Add `MeResource` (`@Authenticated`, `@RunOnVirtualThread`) returning `jwt.getSubject()`
   → verify: tests for 401, and for 200 with `@TestSecurity` + `@JwtSecurity(claims = @Claim(key = "sub", …))`
4. [x] Enable CORS: `quarkus.http.cors.enabled=true`, origins from `CORS_ORIGINS` (default
   `http://localhost:5173`), headers `authorization,content-type`, credentials off
   → verify: a preflight from another origin is refused
5. [x] Send `Cache-Control: no-store` on everything under `/api`
   → verify: the header is present in the test from step 3
6. [x] Use the new development instance as the default issuer in `application.yaml`
   → verify: in `quarkus:dev`, a made-up token with the instance's issuer and key id gets 401
7. [x] Sign in through the frontend (001-04) → verify: the real token gets 200 from `/api/me`

## Notes

- No roles and no user table. A valid token from this Clerk instance is the permission.
- Tests set `sub` explicitly, otherwise `getSubject()` returns null.
- The development instance also has "Allow users to delete their account" turned off. Data is keyed by the Clerk
  user id, so deleting the account would orphan it for good.
- Step 7 was done with a real account on 2026-12-28: waitlist, invitation, Google sign-in, and `/api/me` returned
  the id.
- The development instance is the default for every profile and `%prod` overrides it without a default. The
  YAML config does not understand a combined `%{dev,test}` key.
- `@TestSecurity` skips the real token check, so `TokenTest` sends tokens signed with a key generated for the run.
  It sets the issuer itself: in development and tests Quarkus fills in a default issuer when the setting is
  missing, and a test that reads the issuer from the configuration would not notice.
- Production refuses to start when `CLERK_ISSUER`, `CLERK_JWKS_URL` or `CORS_ORIGINS` is missing or empty. A value
  of only spaces is not caught. Quarkus itself accepts missing origins and then refuses every call from the
  frontend, so `StartupCheck` asks for them.
- `quarkus.http.auth.permission` requires a token for everything under `/api`, in case a resource forgets
  `@Authenticated`. An unknown path there answers 401 without a token.
- Production denies `/q/*`, which holds the OpenAPI document. A health check under `/q/health` would need an
  exception.
- The class and the DTO can be package-private, but **endpoint methods must be `public`**. Quarkus only logs a
  warning during the build and answers 404 otherwise.
- `Cache-Control` is set by `quarkus.http.filter`, not by a response filter class, so that 401s carry it too.
