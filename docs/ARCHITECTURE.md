# Architecture

Money tracker replaces a personal Google spreadsheet with a small web app: a monthly budget, a
portfolio overview, and the history of total wealth. Several people can use it; each sees only their
own data.

Status: **being built**. The [plan index](../plans/INDEX.md) shows what already exists.

## Overview

```
Browser
  │  static files                     │  API calls (Bearer token)
  ▼                                   ▼
Cloudflare Workers                  Cloudflare proxy ── Tunnel (outbound only)
money.kolacek.dev                   money-api.kolacek.dev     │
React app (Vite)                                              ▼
  │                                 Hetzner box, Docker Compose project "money-tracker"
  │ sign-in                           cloudflared ─► api (Quarkus native) ─► db (Postgres 19)
  ▼                                                    │                       │
Clerk ◄──────────── public keys (JWKS) ────────────────┘                       └─► nightly encrypted
                                                       └─► ČNB, Coinmate (rates)     dump to R2
```

## What it costs

Nothing on top of the Hetzner box that already runs. Free-tier limits checked 2026-12-28:

| Piece | Service | Free limit that matters |
| --- | --- | --- |
| Frontend | Cloudflare Workers static assets | Requests for static files are free and unlimited |
| API ingress | Cloudflare Tunnel | Included in the free plan |
| Sign-in | Clerk Hobby | 50,000 monthly retained users, own domain included |
| Backups | Cloudflare R2 | 10 GB stored, no charge for downloads |
| Images + CI | GHCR + GitHub Actions | Free for public repos |
| Rates | ČNB and Coinmate public APIs | No key needed |

## Decisions

| Decision | Why | Not chosen |
| --- | --- | --- |
| Quarkus 4, Java 25, **imperative on virtual threads** | Plain blocking code, and it still scales far beyond this app's needs | Reactive (`Uni`): harder to read and debug, no benefit here |
| **React SPA (Vite)** as static files | Everything is behind login, so server rendering brings nothing | Astro SSR (adds a Worker), Qute pages (clumsy for charts and inline edits) |
| **Clerk** for sign-in | No passwords, resets or e-mail sending to own | Own e-mail + password; direct Google OIDC |
| **Cloudflare Tunnel** into the box | No open ports, no certificates, and no change to anything else on the box | Sharing another project's reverse proxy: couples the deploys of two apps |
| **Own Postgres container**, capped at 256 MB | Financial data stays separate from other apps on the box; independent upgrades and restores | A shared instance: saves some RAM but shares the blast radius |
| **Postgres 19** | Nothing to migrate yet, so start on the newest version and postpone the first major upgrade | Postgres 18, as in qvak |
| **Flyway** with SQL migrations | Same as qvak; plain SQL is easy to review | Liquibase XML (the prototype); nothing is deployed, so nothing to migrate |
| Data keyed by the **Clerk user id** (`owner_id text`) | No user table, no sync, no extra query | Local `users` table: nothing to store in it |
| **Flat feature packages** | About 15 endpoints. Interfaces with one implementation would be most of the code | qvak's `ui`/`domain`/`infrastructure` split with ArchUnit |
| An LLM suggests buying ranges **by copy and paste** | Free, no key on the server, works with any LLM, and the owner sees every number before it is saved | Calling an LLM from the backend: paid per use, and a call can take longer than the frontend waits |
| Deploy with **`docker compose`** and an `.env` on the box | Three containers, one box, already provisioned | A second Ansible project |

## Data model

Money is `numeric`, never floating point. Ids are UUIDv7. All rows except `rate` belong to one owner.

| Table | Columns | Notes |
| --- | --- | --- |
| `budget` | `owner_id`, `month`, `weeks`, `weeks_left`, `balance` | One per month (first day of month). `month is null` = the template |
| `budget_item` | `budget_id`, `position`, `name`, `amount`, `weekly`, `paid`, `note` | Income positive, expense negative |
| `rate` | `currency`, `czk`, `valid_at` | Latest CZK price of 1 EUR / 1 BTC. Shared by all users |
| `portfolio_item` | `owner_id`, `type`, `name`, `currency`, `amount`, `note` | Type: stocks, crypto, real estate, cash, bonds. Currency: CZK, EUR, BTC |
| `purchase` | `portfolio_item_id`, `date`, `czk`, `quantity` | Optional log for EUR and BTC lines |
| `snapshot` | `owner_id`, `date`, `total_czk` | One per day at most |
| `snapshot_type` | `snapshot_id`, `type`, `total_czk` | Total per portfolio type; none for imported and corrected snapshots |
| `goal` | `owner_id`, `amount`, `target_date` | One per user |
| `stock_range` | `owner_id`, `ticker`, `currency`, `expensive_above`, `reasonable_from`, `attractive_from`, `very_attractive_from`, `price`, `date`, `note` | One per ticker. Any currency, nothing is converted. No link to `portfolio_item` |

The SQL is in the sub-plan that introduces each table. Once a migration is merged, the migration is
the truth, not the plan.

## Calculations

All arithmetic happens in the backend. The frontend only formats numbers.

**Budget**

- planned(item) = `amount × weeks` if weekly, otherwise `amount`
- remaining(item) = 0 if paid, else `amount × weeks_left` if weekly, otherwise `amount`
- result = Σ planned
- left after payments = `balance` + Σ remaining, where `balance` is what is on the account right now

An income line must be ticked as paid once the money has arrived. Otherwise it is counted twice: in
the balance and as remaining.

**Portfolio**

- quantity(line) = `amount` + Σ purchases, so a line can be typed by hand, logged, or both
- value(line) = quantity × rate, rounded to 2 decimals; the rate of CZK is 1. Totals add up the rounded values, so
  the numbers on the screen always add up
- average purchase price = Σ `czk` / Σ `quantity`, purchases only
- If a rate is missing, the affected line has no value and **no total is returned**. A total that
  silently skips a line is worse than none.

**History**

- change and change % against the previous snapshot; % is empty when the previous total is 0
- total growth, total gain and days since the first snapshot
- goal: progress, amount missing against the latest snapshot, days left

**Buying ranges**

- Four limits, each lower than the one before, make five ranges without a gap or an overlap
- assessment = the range of the last known price: expensive above `expensive_above`, reasonable from `reasonable_from`,
  attractive from `attractive_from`, very attractive from `very_attractive_from`, and below that worth investigating a
  larger purchase. A price equal to `expensive_above` is still reasonable. Without a price there is no assessment

"Today" is always `Europe/Prague`; the containers run in UTC.

## From the spreadsheet

| Tab | In the app |
| --- | --- |
| Plánování, left side | The template and the month's planned amounts |
| Plánování, right side ("Zbývá") | `balance` (the first row), `paid`, and "Týdnů" as `weeks_left` |
| Plánování, percentage line | An ordinary line with a typed amount |
| Portfolio, incl. side table and helper columns | One flat list of lines; type totals are computed |
| Portfolio, "Kurzy" | `rate`, fetched automatically |
| Vývoj | `snapshot`; the doubling goal per row becomes one goal set by the user |
| EUR | `purchase` rows on the EUR line |
| Akcie - daně | Not built (the tab is empty) |

## API

JSON under `/api`, every endpoint needs a valid token. `{key}` is `template` or `yyyy-MM`.

| Endpoint | Purpose |
| --- | --- |
| `GET /budgets`, `GET /budgets/{key}` | List of months; one budget with computed totals |
| `POST /budgets/{yyyy-MM}` | Create a month as a copy of the template |
| `PUT /budgets/{key}` | Set weeks, weeks left, balance |
| `POST /budgets/{key}/items`, `PUT` / `DELETE /budget-items/{id}` | Edit lines |
| `GET /portfolio` | Lines with their purchases, totals per type, grand total, rates |
| `POST /portfolio/items`, `PUT` / `DELETE /portfolio/items/{id}` | Edit lines |
| `POST /portfolio/items/{id}/purchases`, `DELETE /purchases/{id}` | Purchase log |
| `GET /history` | Snapshots with changes, summary, goal progress |
| `PUT /snapshots/today` | Save today's portfolio total (repeating it overwrites) |
| `PUT` / `DELETE /snapshots/{date}` | Add, correct or remove a row by hand |
| `PUT` / `DELETE /goal` | Set or clear the goal |
| `GET` / `POST /stock-ranges`, `PUT` / `DELETE /stock-ranges/{id}` | Buying ranges of the followed stocks, with the range of the last known price |

## Security

- **Sign-up is closed.** Clerk runs in waitlist mode and the owner approves people one by one. Only
  approved users can obtain a token.
- **The backend trusts only tokens signed by this app's own Clerk instance**: signature, issuer, expiry.
- **Every query filters by `owner_id`** from the token. Someone else's id returns 404, not 403. Every
  resource has a test with a second user.
- **No open ports.** The API is reachable only through the tunnel, Postgres only inside its Docker network.
- Clerk's free plan has no two-factor login. Sign-in is therefore limited to Google and e-mail codes,
  which inherit the protection of the user's Google or e-mail account. Sessions last a fixed 7 days.
- Dumps are encrypted on the box before upload. The box holds only the public key.
- **This repo is public**: no real amounts, account names, IP addresses or secrets in code, tests, docs or plans.

## Assumptions to confirm while building

- The box has about 600 MB of RAM to spare (checked in [plan 002](../plans/002-deployment/MASTER-PLAN.md)).
- CZK is the only base currency.
- The Quarkus 4 native image builds and runs with this set of extensions. The JVM build with
  Postgres 19.0 was tested on 2026-12-28; native was not.
- Flyway keeps working with Postgres 19. It passed the tests, but logs a warning that it has only been
  verified up to version 18. The warning should go away with a later Quarkus update.
