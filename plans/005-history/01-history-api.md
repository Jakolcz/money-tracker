# 005-01 History API

- **Status:** Planned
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

create table goal (
    owner_id    text primary key,
    amount      numeric(14, 2) not null check (amount > 0),
    target_date date not null
);
```

## Steps

1. [ ] Write the calculations as pure functions → verify: unit tests for no snapshot, one snapshot, a previous
   total of 0, a goal already reached and a goal date in the past
2. [ ] `GET /history`: snapshots with change and change %, the summary, and the goal's progress
3. [ ] `PUT /snapshots/today` takes the total from `PortfolioService.total(ownerId)`, never from the request
   → verify: a second call on the same day overwrites; 409 when the portfolio has no total because a rate is missing
4. [ ] `PUT` and `DELETE /snapshots/{date}` for corrections → verify: 400 for a future date
5. [ ] `PUT` and `DELETE /goal`
6. [ ] Test every endpoint as a second user → verify: the other user's rows never appear or change
7. [ ] Test just after midnight in Prague, while it is still the previous day in UTC
   → verify: the snapshot gets the Prague date
