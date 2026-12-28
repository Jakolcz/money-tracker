# 004-02 Portfolio API

- **Status:** Done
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

## Contract

The screen (004-03) is built against this at the same time, so a change here needs a change there. Every write
returns the whole portfolio, purchases included, as the budget does.

| Request | Body | Answer |
| --- | --- | --- |
| `GET /api/portfolio` | | 200 portfolio |
| `POST /api/portfolio/items` | `type`, `name`, `currency`, `amount`, `note` | 201 portfolio |
| `PUT /api/portfolio/items/{id}` | the same | 200 portfolio; 409 when the currency changes and the line has purchases |
| `DELETE /api/portfolio/items/{id}` | | 200 portfolio; the purchases go with the line |
| `POST /api/portfolio/items/{id}/purchases` | `date`, `czk`, `quantity` | 201 portfolio; 409 for a CZK line |
| `DELETE /api/purchases/{id}` | | 200 portfolio |

```json
{
  "total": 16450.00,
  "types": [
    { "type": "STOCKS", "total": 10000.00, "share": 60.8, "items": [
      { "id": "…", "name": "Fond", "currency": "CZK", "amount": 10000.00, "note": null,
        "quantity": 10000.00, "value": 10000.00, "averagePrice": null, "purchases": [] } ] },
    { "type": "CASH", "total": 6450.00, "share": 39.2, "items": [
      { "id": "…", "name": "Eura", "currency": "EUR", "amount": 100, "note": "spořicí účet",
        "quantity": 258, "value": 6450.00, "averagePrice": 24.05, "purchases": [
          { "id": "…", "date": "2026-11-02", "czk": 1900.00, "quantity": 79 },
          { "id": "…", "date": "2026-10-05", "czk": 1900.00, "quantity": 79 } ] } ] }
  ],
  "rates": [ { "currency": "EUR", "czk": 25.00, "validAt": "2026-12-22T23:00:00Z" } ]
}
```

- `types` holds only types with at least one line, always in the order STOCKS, CRYPTO, REAL_ESTATE, CASH, BONDS. Lines
  are in the order they were added, purchases newest first. Sorting lines by value would move them while they are edited.
- Without a rate, `value` of that line, `total` of its type and the grand `total` are null, and so is every `share`.
- `share` is a percentage with one decimal; null as well when the grand total is 0. `averagePrice` is CZK per unit with
  two decimals, from purchases only; null without purchases. An empty portfolio has a total of 0.
- `rates` lists every known rate, whether used or not. `note` can be null. All other fields are always present.
- 400 for: a blank name or one over 100 characters, a note over 500, an unknown type or currency, an amount below 0,
  with more than 10 digits before the decimal point or more than 8 after it (2 for CZK), a purchase date in the future,
  `czk` not above 0 or with more than 2 decimals, `quantity` not above 0 or with more than 8 decimals.
- 404 for an unknown id and for someone else's. A blank note is stored as null.

## Steps

1. [x] Write the valuation as pure functions → verify: unit tests for a CZK line, a EUR line with purchases, a BTC
   line with both, average price, no purchases, and a missing rate (line without value, no total)
2. [x] `GET /portfolio` as in the contract → verify: shares add up to 100 % within rounding; the example from the
   contract is a test
3. [x] Create, edit and delete lines → verify: changing the currency of a line that has purchases returns 409
4. [x] Add and delete purchases → verify: a test for every rule in the contract; adding a purchase and changing the
   currency at the same time cannot leave a CZK line with purchases
5. [x] Expose the total through one public method, for snapshots in 005
6. [x] Test every endpoint as a second user, including purchases reached through someone else's line
   → verify: 404

## Notes

- The contract is unchanged. Some things that it leaves open are a 400 as well. The database could not store `czk` with
  more than 12 digits before the decimal point, `quantity` with more than 10, and a date before year 1. A purchase date
  with a time was cut to its date, which can be a different day than in Prague.
- A portfolio has no row of its own that a change could lock. Every change first takes an advisory lock of Postgres for
  its owner and holds it until the end of the transaction. Changes of one portfolio therefore wait for each other: a
  currency cannot change while a purchase is being added, the second of two deletes answers 404, and every answer
  contains what was saved before it.
- Lines and purchases are read by one query, so an answer never mixes the state before and after another change.
- The order in which lines were added comes from their ids (UUIDv7), so the table needs no column for it.
- Jackson read `"type": 3` as the fourth type. Numbers for enums are now a 400 in the whole API.
- The rules for typed texts moved from the budget to `UserText`, and `TestTokens.as(…)` makes a request of a user.
- For snapshots there is `PortfolioService.total(ownerId)`, which is empty when a rate is missing. The largest possible
  portfolio is bigger than `numeric(14, 2)`, the type of `snapshot.total_czk` in 005-01.
- Each owner filter, the lock, both 409 checks, both orders and the missing-rate rule (a line left out of the total, and
  counted as 0) were broken on purpose, and a test failed for each of them.
