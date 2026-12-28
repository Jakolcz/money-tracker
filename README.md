# money-tracker

A web app that replaces a personal finance spreadsheet: monthly budget, portfolio and wealth history.
Several people can use it, and each sees only their own data.

**Status:** being built, not deployed yet. The [plans](plans/INDEX.md) show what is done.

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
