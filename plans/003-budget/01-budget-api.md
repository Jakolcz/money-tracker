# 003-01 Budget API

- **Status:** Done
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

## Contract

The screen (003-02) is built against this at the same time, so a change here needs a change there. `{key}` is
`template` or `yyyy-MM`. Every write returns the whole updated budget, so the screen never has to reload.

| Request | Body | Answer |
| --- | --- | --- |
| `GET /api/budgets` | | 200, array of month keys, newest first, without the template |
| `GET /api/budgets/{key}` | | 200 budget; 404 for a month that does not exist |
| `POST /api/budgets/{yyyy-MM}` | | 201 budget; 409 if the month exists |
| `PUT /api/budgets/{key}` | `weeks`, `weeksLeft`, `balance` | 200 budget |
| `POST /api/budgets/{key}/items` | `name`, `amount`, `weekly`, `paid`, `note` | 201 budget |
| `PUT /api/budget-items/{id}` | the same | 200 budget |
| `DELETE /api/budget-items/{id}` | | 200 budget |

```json
{
  "key": "2027-01", "weeks": 4, "weeksLeft": 3, "balance": 5000.00,
  "result": 9200.00, "leftAfterPayments": 4400.00,
  "items": [
    { "id": "…", "name": "Výplata", "amount": 10000.00, "weekly": false, "paid": true, "note": null,
      "planned": 10000.00, "remaining": 0 },
    { "id": "…", "name": "Spoření", "amount": -200.00, "weekly": true, "paid": false, "note": null,
      "planned": -800.00, "remaining": -600.00 }
  ]
}
```

- `balance`, `leftAfterPayments` and `note` can be null; `leftAfterPayments` is null exactly when `balance` is.
  All other fields are always present, and marked as required in the OpenAPI file.
- 400 for: a malformed key, a blank name or one over 100 characters, a note over 500, an amount or balance with
  more than 2 decimals or 12 digits before them, `weeks` outside 0–6, `weeksLeft` outside 0–`weeks`.
- In the template, `paid` must be false, `balance` null and `weeksLeft` equal to `weeks`; anything else is a 400.
- 404 for an unknown id and for someone else's. New lines go last. A blank note is stored as null.

## Steps

1. [x] Write the calculations as pure functions on records → verify: unit tests for a one-off line, a weekly
   line, a paid line, `weeks_left` 0, an unpaid income line and a missing balance
2. [x] Add entities and a repository whose methods all take `ownerId`
3. [x] `GET /budgets/template` creates an empty template on first use. `GET /budgets/{yyyy-MM}` returns 404 for a
   month that does not exist → verify: two first calls at the same time leave one template
4. [x] `POST /budgets/{yyyy-MM}` copies the template's lines and weeks, with everything unpaid,
   `weeks_left = weeks` and no balance → verify: a second call returns 409; later template edits do not
   change the month
5. [x] `PUT /budgets/{key}` and the line endpoints, as in the contract below → verify: a test for every rule in it
6. [x] `GET /budgets` lists the caller's months, newest first
7. [x] Test every endpoint as a second user → verify: 404 for ids, own empty list for `GET /budgets`

## Notes

- The template is created by whichever request needs it first, not only by `GET`: also by its `PUT`, by adding a
  line to it, and by creating a month. A new user can therefore start with a month, which is then empty.
- Both inserts into `budget` use `on conflict do nothing`. The second of two parallel requests waits for the first
  and then finds the row, so nothing has to recover from a failed transaction.
- Every change of a budget or its lines locks the budget row first, and loads the lines in a later query. Without
  that, two parallel changes were both saved, but each answer showed the other line in its old state, two added
  lines got the same position, and deleting one line twice ended in a 500. Now the second delete answers 404.
- A missing `name`, `amount`, `weekly`, `paid`, `weeks` or `weeksLeft` is a 400, so that a forgotten `paid` does not
  untick a line. A missing `balance` or `note` counts as null.
- JSON is read strictly in the whole API. By default Jackson stored `weeks: 6.99` as 6, and `"balance": ""` cleared
  the balance. A fraction for a whole number, or text for a number or a boolean, is now a 400.
- `@Digits` lets through exponents near the limit of `int`, such as `1e2147483647`, so amounts also have a minimum
  and a maximum. The NUL character, which Postgres cannot store, is a 400.
- Blank means that nothing can be seen, so non-breaking and zero-width spaces count as blank too.
- The year `0000` is refused as a malformed key. Postgres has no year 0, and the month came back as `0001-01`.
- In the OpenAPI file `balance`, `leftAfterPayments` and `note` of a budget are required and nullable: the answer
  always contains them, and the TypeScript type is `number | null` instead of an optional field.
- `@ResponseStatus(201)` alone is not enough: the OpenAPI file would still say 200. `@APIResponseSchema` sets the
  201, but the answer has no body there unless the class also has `@Produces`.
- Hibernate's schema check wants `short` for a `smallint` column and refuses to start with `int`.
- Each owner filter, both locks, both `on conflict` clauses and the order of lines were broken one at a time; the
  tests failed every time.
