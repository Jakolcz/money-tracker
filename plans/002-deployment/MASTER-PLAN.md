# 002 Deployment — master plan

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

`https://money.kolacek.dev` runs the shell from 001 against `https://money-api.kolacek.dev` on the Hetzner
box, with nightly encrypted backups that have been restored once. Extra monthly cost: zero.

## Scope

In: image build, server stack, tunnel, production Clerk, Cloudflare hosting, backups.
Out: automatic backend deploys, monitoring beyond container restarts.

## Sub-plans, in order

1. [Native image build](01-native-image.md)
2. [Server stack and tunnel](02-server-stack.md)
3. [Production sign-in and frontend](03-frontend-and-clerk.md)
4. [Backups](04-backups.md)

## Rules for this plan

- Nothing about the box, its address or other apps on it goes into this public repo.
- Nothing already running on the box is changed or restarted.

## Risks

| Risk | Handling |
| --- | --- |
| Native build fails with Quarkus 4 | Ship the JVM image instead and raise the memory limit to 512 MB. Decide in 002-01 |
| Not enough free memory on the box | Check before starting 002-02; all containers have hard limits |
| Wildcard certificate covers one level only | Use `money-api.kolacek.dev`, not `api.money.kolacek.dev` |
