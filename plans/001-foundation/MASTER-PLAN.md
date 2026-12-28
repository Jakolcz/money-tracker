# 001 Foundation — master plan

- **Status:** In Progress
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

A signed-in user opens the React app, and the app shows data from a protected endpoint of an imperative
Quarkus backend. Nothing of the 2025 prototype is left. Everything runs locally with three commands.

## Scope

In: repo layout, backend stack swap, token checks, frontend skeleton, CI for both, repo safeguards.
Out: hosting (002) and any budget or portfolio feature.

## Sub-plans, in order

1. [Repo layout and cleanup](01-repo-layout.md)
2. [Imperative backend](02-imperative-backend.md)
3. [Sign-in on the backend](03-backend-auth.md)
4. [Frontend shell](04-frontend-shell.md)
5. [Repo safeguards](05-repo-safeguards.md)

## Done when

- `./mvnw test` and `npm run build && npm test` pass locally and in CI.
- `grep -rE "Uni<|Multi<|liquibase|reactive" backend/src backend/pom.xml` finds nothing.
- The "Current state" section is gone from `CLAUDE.md`.
