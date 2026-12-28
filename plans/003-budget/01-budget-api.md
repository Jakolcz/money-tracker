# 003-01 Budget API

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

The budget endpoints from [ARCHITECTURE.md](../../docs/ARCHITECTURE.md#api) work and return computed totals.

## Schema

`V1__budget.sql`, added in 001-02:

```sql
create table budget (
    id         uuid primary key default uuidv7(),
    owner_id   text not null,
    month      date check (extract(day from month) = 1), -- null = the template
    weeks      smallint not null default 4,
    weeks_left smallint not null default 4,
    balance    numeric(14, 2),
    unique nulls not distinct (owner_id, month),
    check (weeks between 0 and 6 and weeks_left between 0 and weeks)
);

create table budget_item (
    id        uuid primary key default uuidv7(),
    budget_id uuid not null references budget on delete cascade,
    position  integer not null,
    name      text not null,
    amount    numeric(14, 2) not null, -- income positive, expense negative
    weekly    boolean not null default false,
    paid      boolean not null default false,
    note      text
);

create index on budget_item (budget_id, position);
```

## Steps

1. [ ] Write the calculations as pure functions on records → verify: unit tests for a one-off line, a weekly
   line, a paid line, `weeks_left` 0, an unpaid income line and a missing balance
2. [ ] Add entities and a repository whose methods all take `ownerId`
3. [ ] `GET /budgets/template` creates an empty template on first use. `GET /budgets/{yyyy-MM}` returns 404 for a
   month that does not exist → verify: two first calls at the same time leave one template
4. [ ] `POST /budgets/{yyyy-MM}` copies the template's lines and weeks, with everything unpaid,
   `weeks_left = weeks` and no balance → verify: a second call returns 409; later template edits do not
   change the month
5. [ ] `PATCH /budgets/{key}` and the line endpoints. New lines go last. The template accepts no `paid` and no
   balance (400) → verify: validation tests for a blank name, too many decimals and `weeks_left > weeks`
6. [ ] `GET /budgets` lists the caller's months, newest first
7. [ ] Test every endpoint as a second user → verify: 404 for ids, own empty list for `GET /budgets`
