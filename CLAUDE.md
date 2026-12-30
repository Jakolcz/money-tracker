# CLAUDE.md — money-tracker

A web app that replaces a personal finance spreadsheet: monthly budget, portfolio, wealth history.
Several users, each with private data. Cost must stay at zero beyond the existing Hetzner box.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before any non-trivial change. It holds the
decisions, data model, calculation rules and API.

## This repo is public

Never commit real amounts, names of the owner's accounts or brokers, the spreadsheet link, IP addresses,
or secrets. This covers tests, seed data, docs, plans, commit messages and screenshots. Use invented
round numbers. Files with real data go in `private/`, which is git-ignored.

## Layout

    backend/    Quarkus REST API
    frontend/   React app (Vite), static files on Cloudflare
    infra/      Compose files (dev database, production stack), backup script
    docs/       Architecture and runbooks
    plans/      Plans, used instead of a ticket system

`../qvak.cz` is a private sibling project with the same stack and working examples of the Clerk setup,
the native image workflow and API type generation. Copy patterns from it, but no private details, and
mind the differences listed below.

## Commands

Backend (in `backend/`). Needs JDK 25 in `JAVA_HOME`; the `java` on `PATH` may be older. Tests need
Docker running.

    ./mvnw quarkus:dev                  # API on :8080
    ./mvnw test                         # all tests
    ./mvnw test -Dtest=BudgetLineTest   # one class
    ./mvnw package -Dnative -Dquarkus.native.container-build=true

Frontend (in `frontend/`). Before `generate-api`, run `./mvnw package -DskipTests` in `backend/`; it writes the
OpenAPI file, which is otherwise missing or old.

    npm run dev                         # app on :5173
    npm run generate-api                # TypeScript types from the backend's OpenAPI file
    npm run build                       # type check + build
    npm run lint
    npm test

Dev database: `docker compose -f infra/compose.dev.yml up -d` (port 5433; qvak uses 5432).

## Backend rules

- **Blocking code on virtual threads.** Put `@RunOnVirtualThread` and `@Authenticated` on every resource
  class. No `Uni`, `Multi` or reactive extensions, except to limit the time of a whole call to another service, as
  in `RateRefresh`; a read timeout ends with the first byte. `application.yaml` also requires a token for all of
  `/api/*`, as a safety net for a forgotten annotation.
- **Packages by feature**: `budget`, `portfolio`, `rate`, `history`, `stock` under `dev.kolacek.moneytracker`.
  Everything is package-private unless another feature needs it. The exception is **endpoint methods, which
  must be `public`**: Quarkus skips others with only a build warning, and they answer 404.
- **Few layers**: resource → repository. Add a service class only when there is logic to hold. No
  interface with a single implementation. Unlike qvak: no `ui`/`domain`/`infrastructure`, no MapStruct.
- **Ownership**: the owner is `jwt.getSubject()`. Every repository method that touches user data takes
  `ownerId` and filters by it. Never load by id alone. A foreign id gives 404. Every resource needs a
  test with a second user.
- **Money is `BigDecimal` / `numeric`**, never `double`. Round only when storing CZK (2 places, `HALF_UP`).
- **Calculations** are pure functions on records with plain unit tests, no `@QuarkusTest`.
- **"Today"** is Prague time from the injected `Clock`: `LocalDate.now(clock.withZone(ZoneId.of("Europe/Prague")))`.
  Tests set it with `QuarkusMock.installMockForType`. The browser uses the day the API returns, not its own clock.
- **Dates in a path** are a `String`, parsed and checked for the years 1 to 9999. Bound as a `LocalDate`, a malformed one
  gives a 404, and extreme ones a 500 from Postgres.
- **DTOs are records.** Put `@NotNull` on response fields that are always present, otherwise the
  generated TypeScript types make every field optional.
- **Answers with 201** need `@ResponseStatus(201)`, `@APIResponseSchema(value = …, responseCode = "201")` and
  `@Produces(APPLICATION_JSON)` on the class. Without all three the generated types are wrong.
- **After changing the API**, regenerate and commit `frontend/src/api/schema.d.ts` in the same pull request.
- **Changes to a parent with children** lock the parent row first and load the children in a later query, as in
  `BudgetRepository`. Without a parent row, lock the owner as `PortfolioRepository.lock` does. Otherwise parallel
  changes answer with outdated data.
- **Typed texts** follow the rules in `UserText`. Amounts need `@DecimalMin` and `@DecimalMax` next to `@Digits`,
  which lets absurd exponents through.
- **Tests with two users** send real signed tokens from `TestTokens`; `Parallel` runs requests at the same time.
  Tests never call the internet: `FakeSources` plays the rate sources.
- **Entities**: Lombok `@Getter`/`@Setter` only, never `@Data`. Id is
  `@Id @UuidGenerator(style = UuidGenerator.Style.VERSION_7) UUID id`.
  A `smallint` column needs `short`.
- **Date columns** need `@JdbcTypeCode(SqlTypes.LOCAL_DATE)`. By default Hibernate uses `java.sql.Date` and its old
  calendar: some days before 15 October 1582 come back as another day or as a 500, many of them only after several
  reads on one connection. Only `Budget.month` and `Goal.targetDate` do without it, because they never hold such a day.
- **Flyway owns the schema** (`db/migration/VN__name.sql`); Hibernate only validates. Never edit a
  merged migration.
- **Postgres 19** in development, tests and production (qvak is on 18). Flyway's warning that 19 is newer
  than its verified version is expected.

Quarkus 4 differences that catch out older knowledge:

- Jackson 3: `tools.jackson.databind`, not `com.fasterxml.jackson.databind`. Annotations keep the old package.
- Hibernate 8 does not turn `ownerId` into `owner_id` by itself. `application.yaml` must set
  `physical-naming-strategy` to `org.hibernate.boot.model.naming.PhysicalNamingStrategySnakeCaseImpl`.
- The test dependency is `quarkus-junit`, not `quarkus-junit5`.
- When unsure, check the [4.0 migration guide](https://github.com/quarkusio/quarkus/wiki/Migration-Guide-4.0).

## Frontend rules

- **UI texts are Czech**, written directly in components. Code, comments and docs are English.
- **Never compute money in the browser.** Show what the API returns, formatted with
  `Intl.NumberFormat('cs-CZ')`.
- **API types are generated** into `src/api/schema.d.ts`, which is committed. After changing the API, run
  `generate-api` and commit the result; CI fails if it is stale.
- **New screens reuse `src/editing`**, and their tests `src/testScreen.tsx`. Look there before writing a form, an
  amount field or an error text. Numbers are read and shown by `src/amount.ts` only.
- **Amounts are typed without a sign**; the budget has a Výdaj / Příjem choice. A minus is too easy to lose on a phone.
- **Saving an edit** sends the changed fields on top of the freshest copy, one call at a time (`src/api/queue.ts`,
  `src/editing/useSaved.ts`), so that an old tab does not undo changes made on another device. Do not store typed text in the browser.
- **A snapshot stores only what the user has seen**, because nobody can recreate it later. If the portfolio changed
  between showing and saving, store nothing and ask again (`src/portfolio`, `src/history`).
- **Recharts** is imported only in `src/history/HistoryChart.tsx`, and that file only through `LazyChart`, so that the other
  screens do not load it.
- **Component tests** start with `// @vitest-environment happy-dom` and use a stub API, as in `src/budget`
  and `src/portfolio`.
- Tailwind utilities, no custom stylesheets beyond the theme. Must work on a phone.
- Keep TypeScript on 5.x: `openapi-typescript` does not support newer versions.
- Use `@clerk/react`; `@clerk/clerk-react` is deprecated.

## Plans

Non-trivial work gets a plan. The index is [plans/INDEX.md](plans/INDEX.md).

- `plans/NNN-slug/MASTER-PLAN.md` holds the goal, scope and order of sub-plans.
- `plans/NNN-slug/NN-slug.md` are the sub-plans: one reviewable change each, with steps and checks.
- Status is `Planned`, `In Progress`, `Blocked`, `Done` or `Cancelled`. It lives in the plan file **and**
  in the index; update both in the same commit. A master plan is Done when all its sub-plans are.
- Tick steps as they are verified. Write down anything that turned out different from the plan.
- Ideas nobody has started go to [plans/BACKLOG.md](plans/BACKLOG.md), not into a plan.

## Shipping

The frontend deploys itself on every push to `main`; the backend is deployed by hand. When a change
needs both, **deploy the backend first**, then push the frontend.

`main` takes changes only through a pull request with green "Backend tests" and "Frontend checks". Both are
matched by job name, so renaming a job means changing the ruleset on GitHub.

## Keeping this file useful

Update it in the same change when a rule, command or gotcha changes. Keep it short: rules here,
reasoning in the architecture doc, progress in plans. Split into `backend/CLAUDE.md` and
`frontend/CLAUDE.md` only when one of those sections outgrows a screen.
