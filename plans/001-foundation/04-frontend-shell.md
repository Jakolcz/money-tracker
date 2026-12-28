# 001-04 Frontend shell

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

A React app in Czech with sign-in, navigation between three empty screens, and typed API calls.

## Steps

1. [ ] Create `frontend/` with Vite (React + TypeScript), Tailwind 4 through `@tailwindcss/vite`,
   `react-router`, `@clerk/react`, `@clerk/localizations` (`csCZ`) and Vitest. Pin TypeScript to 5.x
   → verify: `npm run build` passes
2. [ ] Add `npm run generate-api`:
   `openapi-typescript ../backend/target/openapi/openapi.json -o src/api/schema.d.ts`. Commit the output.
   The file is produced by a backend build; no running server is needed
   → verify: `MeResource`'s response type appears in `schema.d.ts`
3. [ ] Write `src/api/client.ts`: one typed `fetch` wrapper that adds the Clerk token, parses JSON and
   throws an error carrying the status. Base URL from `VITE_API_BASE_URL`
   → verify: unit tests for the token header, a 4xx and a network failure
4. [ ] Build the layout: header, account button, navigation to Rozpočet (`/`), Portfolio (`/portfolio`) and
   Vývoj (`/vyvoj`); a bottom bar on phones. Signed-out visitors see sign-in and the waitlist form
   → verify: signed in, the page shows the id from `/api/me`; checked at 375 px width
5. [ ] Add `.github/workflows/frontend-ci.yml`: build the backend's OpenAPI file, run `generate-api`,
   fail on `git diff --exit-code`, then `npm run build` and `npm test`. Trigger on `frontend/**` and `backend/**`
   → verify: an API change without regenerated types turns CI red
6. [ ] Add `npm` for `/frontend` to Dependabot, ignoring major versions of TypeScript
7. [ ] Remove "Current state" from `CLAUDE.md` and check that its commands are right

## Notes

- No data-fetching library. Every screen loads one resource and reloads it after a change; a small hook
  covers that. Revisit if screens start sharing data.
- Check Clerk's current React docs for component names; they changed in recent major versions.
