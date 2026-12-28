# 004-02 Portfolio API

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

The portfolio endpoints from [ARCHITECTURE.md](../../docs/ARCHITECTURE.md#api) work, including the purchase log.

## Schema

`V3__portfolio.sql`:

```sql
create table portfolio_item (
    id       uuid primary key default uuidv7(),
    owner_id text not null,
    type     text not null check (type in ('STOCKS', 'CRYPTO', 'REAL_ESTATE', 'CASH', 'BONDS')),
    name     text not null,
    currency text not null default 'CZK' check (currency in ('CZK', 'EUR', 'BTC')),
    amount   numeric(18, 8) not null default 0,
    note     text
);

create index on portfolio_item (owner_id);

create table purchase (
    id                uuid primary key default uuidv7(),
    portfolio_item_id uuid not null references portfolio_item on delete cascade,
    date              date not null,
    czk               numeric(14, 2) not null check (czk > 0),
    quantity          numeric(18, 8) not null check (quantity > 0)
);

create index on purchase (portfolio_item_id, date);
```

## Context

A line's quantity is `amount` **plus** its purchases. That way a line can be typed by hand and later get a
purchase log, without converting anything or losing the original number.

## Steps

1. [ ] Write the valuation as pure functions → verify: unit tests for a CZK line, a EUR line with purchases, a BTC
   line with both, average price, no purchases, and a missing rate (line without value, no total)
2. [ ] `GET /portfolio`: lines sorted by type and value, totals and shares per type, grand total, rates with
   their dates → verify: shares add up to 100 % within rounding; an empty portfolio returns 0, not an error
3. [ ] Create, edit and delete lines → verify: changing the currency of a line that has purchases returns 409
4. [ ] List, add and delete purchases → verify: 400 for a purchase on a CZK line or with a future date
5. [ ] Expose the total through one public method, for snapshots in 005
6. [ ] Test every endpoint as a second user, including purchases reached through someone else's line
   → verify: 404
