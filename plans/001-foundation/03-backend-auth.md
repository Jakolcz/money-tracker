# 001-03 Sign-in on the backend

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

`GET /api/me` returns the caller's user id for a valid Clerk token, and 401 without one.

## Steps

1. [ ] **Manual:** create a new Clerk application "money-tracker", separate from any other. Enable Google
   and e-mail code, disable passwords, switch sign-up to waitlist mode
   → verify: a new address can only join the waitlist
2. [ ] Add `quarkus-smallrye-jwt` and the test dependencies `quarkus-test-security` and
   `quarkus-test-security-jwt`. Configure `mp.jwt.verify.issuer` and `mp.jwt.verify.publickey.location`
   from `CLERK_ISSUER` and `CLERK_JWKS_URL`, with the development instance as the default for `%dev` and
   `%test` and no default for `%prod` → verify: production refuses to start without them
3. [ ] Add `MeResource` (`@Authenticated`, `@RunOnVirtualThread`) returning `jwt.getSubject()`
   → verify: tests for 401, and for 200 with `@TestSecurity` + `@JwtSecurity(claims = @Claim(key = "sub", …))`
4. [ ] Enable CORS: `quarkus.http.cors.enabled=true`, origins from `CORS_ORIGINS` (default
   `http://localhost:5173`), headers `authorization,content-type`, credentials off
   → verify: a preflight from another origin is refused
5. [ ] Send `Cache-Control: no-store` on everything under `/api`
   → verify: the header is present in the test from step 3

## Notes

- No roles and no user table. A valid token from this Clerk instance is the permission.
- Tests set `sub` explicitly, otherwise `getSubject()` returns null.
