# 001-01 Repo layout and cleanup

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

The Maven project lives in `backend/`, the scaffold leftovers are gone, and CI runs the tests.

## Steps

1. [ ] `git mv` `src`, `pom.xml`, `mvnw`, `mvnw.cmd`, `.mvn` and `.dockerignore` into `backend/`
   → verify: `git log --follow backend/pom.xml` still shows the old history
2. [ ] Delete `ExampleResource`, `SomePage`, `page.qute.html`, their tests, and all Dockerfiles except
   `Dockerfile.native-micro` → verify: `./mvnw compile` passes in `backend/`
3. [ ] Add `infra/compose.dev.yml`: `postgres:19-alpine`, database, user and password `moneytracker`,
   port `5433:5432`, volume mounted at `/var/lib/postgresql` (since version 18 the image refuses `/data`)
   → verify: the container is healthy while qvak's dev database is running too
4. [ ] Add `.github/workflows/backend-ci.yml`: JDK 25, `sh ./mvnw -B test`, only for changes under
   `backend/**` → verify: green on the pull request
5. [ ] Add `.github/dependabot.yml` for Maven and GitHub Actions, with one group for `io.quarkus*`
6. [ ] Replace the generated `README.md` with a short one: what it is, how to run it, link to the docs

## Notes

- Move and edit in separate commits, otherwise git loses the file history.
- `mvnw` has no executable bit when committed from Windows; CI must call it through `sh`.
