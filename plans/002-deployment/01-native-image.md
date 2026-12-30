# 002-01 Native image build

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

Every push to `main` that touches the backend publishes a tested native image to GHCR.

## Steps

1. [ ] Build and start the native image locally:
   `./mvnw package -Dnative -Dquarkus.native.container-build=true`, then `Dockerfile.native-micro`
   → verify: it migrates an empty Postgres 19, `/api/me` returns 401 without a token and 200 with a real
   development token. Note its memory use here
2. [ ] Add `.github/workflows/backend-image.yml` for pushes to `main` under `backend/**`: test, native build,
   push `ghcr.io/jakolcz/money-tracker-backend` tagged with the short commit hash and `latest`. Set
   `provenance: false` and `sbom: false`, so that one push is one version
   → verify: the image appears with both tags
3. [ ] **Manual:** set the package to public after the first push, so the box needs no registry login
   → verify: `docker pull` works while logged out

## Notes

- Since this plan was written, the backend got a scheduler, two REST clients and many more records. So the first native
  build has to prove more than the start: both rates arrive, and one budget, one portfolio line with a purchase, one
  snapshot, one goal and one stock with its buying ranges can be saved and read. Missing reflection or resources show up
  only there.
- No version numbers or release commits. The commit hash identifies a build.
- The image contains only compiled code from this public repo. All configuration comes from the environment.
- qvak's release workflow is the working example for the native build and push steps.
