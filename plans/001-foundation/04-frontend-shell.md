# 001-04 Frontend shell

- **Status:** In Progress
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

A React app in Czech with sign-in, navigation between three empty screens, and typed API calls.

## Steps

1. [x] Create `frontend/` with Vite (React + TypeScript), Tailwind 4 through `@tailwindcss/vite`,
   `react-router`, `@clerk/react`, `@clerk/localizations` (`csCZ`) and Vitest. Pin TypeScript to 5.x
   → verify: `npm run build` passes
2. [ ] Add `npm run generate-api`:
   `openapi-typescript ../backend/target/openapi/openapi.json -o src/api/schema.d.ts`. Commit the output.
   The file is produced by a backend build; no running server is needed
   → verify: `MeResource`'s response type appears in `schema.d.ts`
3. [x] Write `src/api/client.ts`: one typed `fetch` wrapper that adds the Clerk token, parses JSON and
   throws an error carrying the status. Base URL from `VITE_API_BASE_URL`
   → verify: unit tests for the token header, a 4xx and a network failure
4. [ ] Build the layout: header, account button, navigation to Rozpočet (`/`), Portfolio (`/portfolio`) and
   Vývoj (`/vyvoj`); a bottom bar on phones. Signed-out visitors see sign-in and the waitlist form
   → verify: signed in, the page shows the id from `/api/me`; checked at 375 px width
5. [ ] Add `.github/workflows/frontend-ci.yml`: build the backend's OpenAPI file, run `generate-api`,
   fail on `git diff --exit-code`, then run the linter from the Vite template, `npm run build` and `npm test`.
   Name the job "Frontend checks" and run it on every pull request, without a path filter
   ([001-05](05-repo-safeguards.md) explains why)
   → verify: an API change without regenerated types turns CI red
6. [ ] Manual, after the merge: add "Frontend checks" to the required checks in the `main` ruleset, and
   JavaScript/TypeScript to CodeQL → verify: the check shows as required and the first scan finishes
7. [x] Add `npm` for `/frontend` to Dependabot, ignoring major versions of TypeScript, with three groups:
   `react` (`react`, `react-dom`, `@types/react*`), `tailwind` (`tailwindcss`, `@tailwindcss/*`) and
   `frontend` (everything else, minor and patch only)
8. [ ] Remove "Current state" from `CLAUDE.md` and check that its commands are right

## Notes

- No data-fetching library. Every screen loads one resource and reloads it after a change; a small hook
  covers that. Revisit if screens start sharing data.
- Check Clerk's current React docs for component names; they changed in recent major versions.
- Blocked: step 2 and the stale-types check in step 5 wait for the merge of 001-03. Until then
  `src/api/client.ts` holds one hand-written type, `Me`, marked as temporary. The rest of step 5 works.
- GitHub checks `dependabot.yml` on the pull request, and it passed there.
- Step 4 is built. The signed-in pages were checked at 375 px and 1280 px, also with the keyboard only, with a
  stub in place of Clerk and the API. The sign-in and waitlist forms were checked with the real Clerk
  development instance. Still open: a real sign-in, the id from the real `/api/me`, and the link from the
  sign-in form to `/cekaci-listina`, which Clerk shows only in waitlist mode (001-03, step 1).
- The API client uses the standalone `getToken` from `@clerk/react`, so callers do not pass a token around.
- `strict` is set in both `tsconfig` files. The Vite template leaves it out because TypeScript 6 and later turn
  it on by default; 5.x does not.
- Vitest is on 4.1, because 5 does not support Node 25. CI runs Node 24.
