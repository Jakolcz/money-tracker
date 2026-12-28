# 001-02 Imperative backend

- **Status:** Done
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

The backend starts on blocking extensions and virtual threads, and Flyway creates the first tables.

## Context

This combination was tried in a throwaway project on 2026-12-28 with Quarkus 4.0.2.1, JDK 25 and
Postgres 19.0: tests passed, requests ran on virtual threads, and the schema was validated. Flyway warned that
Postgres 19 is newer than the last version it was verified with; that is expected for now.

## Steps

1. [x] Replace the dependencies in `pom.xml`
   - out: every `*reactive*` one, `quarkus-rest-qute`, `quarkus-liquibase`, `quarkus-elytron-security-common`,
     `quarkus-security`, `quarkus-jacoco`, MapStruct with both of its processor paths
   - in: `quarkus-rest-jackson`, `quarkus-hibernate-orm-panache`, `quarkus-flyway`,
     `quarkus-flyway-postgresql`, `quarkus-hibernate-validator`, `quarkus-smallrye-openapi`,
     `quarkus-config-yaml`

   → verify: `./mvnw dependency:tree` lists no reactive Hibernate or Liquibase
2. [x] Delete the prototype: entities, repositories, services, mapper, resources, templates, styles and
   Liquibase files → verify: only new code is left under `src/main`
3. [x] Replace `application.properties` with `application.yaml`:

   ```yaml
   quarkus:
     datasource:
       db-kind: postgresql
       db-version: "19"
       devservices:
         image-name: postgres:19-alpine
     hibernate-orm:
       physical-naming-strategy: org.hibernate.boot.model.naming.PhysicalNamingStrategySnakeCaseImpl
       schema-management:
         strategy: validate
     flyway:
       migrate-at-start: true
     smallrye-openapi:
       store-schema-directory: target/openapi
   "%dev":
     quarkus:
       datasource:
         username: moneytracker
         password: moneytracker
         jdbc:
           url: jdbc:postgresql://localhost:5433/moneytracker
   "%prod":
     quarkus:
       datasource:
         username: ${DB_USERNAME}
         password: ${DB_PASSWORD}
         jdbc:
           url: ${DB_URL}
           max-size: 5
   ```

   Leave the test datasource unset so that Dev Services start a throwaway database.
4. [x] Add `db/migration/V1__budget.sql` from [003-01](../003-budget/01-budget-api.md), so that the first
   deployment already proves migrations work → verify: `quarkus:dev` logs one applied migration
5. [x] Add one `@QuarkusTest` that starts the app → verify: `./mvnw test` passes

## Notes

- `quarkus-rest` is gone from the list too: `quarkus-rest-jackson` brings it.
- Quarkus REST itself is built on Mutiny, so `dependency:tree` still shows `io.smallrye.reactive` and
  `resteasy-reactive` artifacts. That is expected; only reactive Hibernate, its database client and Liquibase
  had to go.
- Until 003-01 adds the first entity, Hibernate has nothing to validate. The test checks that Flyway
  applied every migration.
