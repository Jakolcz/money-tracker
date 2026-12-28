# money-tracker

A web app that replaces a personal finance spreadsheet: monthly budget, portfolio and wealth history.
Several people can use it, and each sees only their own data.

**Status:** being rebuilt. The code in `backend/` is still a 2025 prototype that must not be deployed;
[plan 001](plans/001-foundation/MASTER-PLAN.md) replaces it. The prototype does not use the development
database below yet; that comes with [001-02](plans/001-foundation/02-imperative-backend.md).

## Run it

You need JDK 25 in `JAVA_HOME` and Docker. From the repo root:

```shell
docker compose -f infra/compose.dev.yml up -d   # Postgres on port 5433
cd backend
./mvnw quarkus:dev                              # http://localhost:8080
```

Run the tests with `./mvnw test` in `backend/`.

## Docs

- [Architecture](docs/ARCHITECTURE.md): decisions, data model, calculation rules and API
- [Plans](plans/INDEX.md): what is done and what comes next
- [CLAUDE.md](CLAUDE.md): code rules and all commands

## License

[Apache 2.0](LICENSE)
