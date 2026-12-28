# 005-01 History API

- **Status:** Done
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

The history, snapshot and goal endpoints from [ARCHITECTURE.md](../../docs/ARCHITECTURE.md#api) work.

## Schema

`V4__history.sql`:

```sql
create table snapshot (
    id        uuid primary key default uuidv7(),
    owner_id  text not null,
    date      date not null,
    total_czk numeric(24, 2) not null, -- the largest possible portfolio does not fit 14 digits
    unique (owner_id, date)
);

create table snapshot_type (
    snapshot_id uuid not null references snapshot on delete cascade,
    type        text not null check (type in ('STOCKS', 'CRYPTO', 'REAL_ESTATE', 'CASH', 'BONDS')),
    total_czk   numeric(24, 2) not null,
    primary key (snapshot_id, type)
);

create table goal (
    owner_id    text primary key,
    amount      numeric(14, 2) not null check (amount > 0),
    target_date date not null
);
```

## Contract

The screen (005-02) is built against this at the same time, so a change here needs a change there. Every write
returns the whole history, as in the budget and the portfolio.

| Request | Body | Answer |
| --- | --- | --- |
| `GET /api/history` | | 200 history |
| `PUT /api/snapshots/today` | | 200 history; 409 when the portfolio is empty or has no total because a rate is missing |
| `PUT /api/snapshots/{date}` | `total` | 200 history; adds the row or corrects it |
| `DELETE /api/snapshots/{date}` | | 200 history; 404 when there is none; also for a future date |
| `PUT /api/goal` | `amount`, `targetDate` | 200 history |
| `DELETE /api/goal` | | 200 history, also when there was none |

```json
{
  "snapshots": [
    { "date": "2026-12-28", "total": 110000.00, "change": 10000.00, "changePercent": 10.00,
      "types": [ { "type": "STOCKS", "total": 80000.00 }, { "type": "CASH", "total": 30000.00 } ] },
    { "date": "2026-11-30", "total": 100000.00, "change": 20000.00, "changePercent": 25.00, "types": [] },
    { "date": "2026-10-01", "total": 80000.00, "change": null, "changePercent": null, "types": [] }
  ],
  "summary": { "firstDate": "2026-10-01", "days": 88, "gain": 30000.00, "growthPercent": 37.50 },
  "goal": { "amount": 200000.00, "targetDate": "2027-12-31", "progressPercent": 55.00, "missing": 90000.00,
            "daysLeft": 368 }
}
```

The example assumes that today is 2026-12-28.

- `snapshots` are newest first, `types` in the order of the portfolio. `types` is empty for a row added or corrected by
  hand and for imported ones: a typed total has no parts. Correcting a row to the total it already has keeps them.
- `change` and `changePercent` compare with the previous snapshot; null for the first one, and `changePercent` also when
  the previous total is 0.
- `summary` is null without snapshots. `days` runs from the first snapshot to today. `gain` and `growthPercent` compare
  the latest snapshot with the first; `growthPercent` is null when the first total is 0.
- `goal` is null when none is set. `progressPercent` and `missing` are null without snapshots. `progressPercent` is rounded
  down, so that 100 means reached, and can be above 100. `missing` is never below 0. `daysLeft` is negative after the date.
- Percentages have two decimals. Except where null is mentioned, every field is always present.
- 400 for: a malformed date, one outside the years 1 to 9999, a future date in `PUT`, a `total` below 0, an `amount` not
  above 0, either of them with more than 2 decimals or 12 digits before them, a `targetDate` before today or after the
  year 9999. `DELETE` takes a future date, so that a typing error from the import can be removed.

## Steps

1. [x] Write the calculations as pure functions → verify: unit tests for no snapshot, one snapshot, a previous
   total of 0, a goal already reached and a goal date in the past
2. [x] `GET /history`: snapshots with change and change %, the summary, and the goal's progress
3. [x] `PUT /snapshots/today` takes the total and the totals per type from one call to the portfolio feature, never from
   the request. That call replaces `PortfolioService.total` → verify: a second call on the same day overwrites, and types
   that are gone disappear; the parts add up to the total; both cases of the 409
4. [x] `PUT` and `DELETE /snapshots/{date}` by hand → verify: a test for every rule in the contract
5. [x] `PUT` and `DELETE /goal`
6. [x] Two saves on the same day at the same time → verify: one row, no 500, types of one of them
7. [x] Test every endpoint as a second user → verify: the other user's rows never appear or change
8. [x] Test just after midnight in Prague, while it is still the previous day in UTC
   → verify: the snapshot gets the Prague date

## Notes

- Two things were added to the contract. No date can be after the year 9999: it would not be `yyyy-MM-dd`, and the
  largest years do not fit into the database, not even when only looking for them. And `DELETE` takes a future date. The
  import writes straight into the tables, and a row in the future would stay the latest one and spoil the summary and
  the goal.
- Every change takes the same lock per owner as a change of the portfolio. Saves of one day therefore wait for each
  other, and a snapshot also waits for a change of the portfolio that is being saved, and contains it. The query is only
  in `PortfolioRepository.lock`; the history reaches it through `PortfolioService.lock`.
- `PortfolioService.total` returns a `PortfolioTotal`: the total and the totals per type, all from the one answer that the
  screen shows. It is still empty when a rate is missing. For an empty portfolio it has no types, and the 409 comes from
  the history.
- The time comes from a `Clock` bean, so tests can set it. The history is the only user so far; the portfolio still asks
  the system.
- The snapshots and their types are read by one query, however many there are, and the goal by a second one.
- A typed total comes back from the write as it was typed (`20`) and from the next read with two decimals (`20.00`). In
  JSON it is the same number.
- Broken on purpose, and a test failed for each: the four owner filters of the history and the one of the portfolio, both
  409 rules, a type total that does not fit the total, types left from an earlier save, the lock, Prague time (replaced by
  UTC and by a fixed offset), both roundings, the limit for exponents, and the types loaded by a query per snapshot.
