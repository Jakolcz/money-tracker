# 006-01 Buying ranges API

- **Status:** Planned
- **Created:** 2026-12-30
- **Updated:** 2026-12-30

## Goal

Buying ranges can be saved, changed, deleted and read, and the API says in which range the price is.

## Context

A new package `stock`, built like the portfolio lines: `PortfolioResource`, `PortfolioItem` and `PortfolioItemRequest` are
the pattern. No service class; the only logic is one pure function.

## Schema

`V5__stock_range.sql`:

```sql
create table stock_range (
    id                   uuid primary key default uuidv7(),
    owner_id             text not null,
    ticker               text not null,
    currency             text not null check (currency ~ '^[A-Z]{3}$'), -- any, nothing is converted
    expensive_above      numeric(14, 2) not null,
    reasonable_from      numeric(14, 2) not null,
    attractive_from      numeric(14, 2) not null,
    very_attractive_from numeric(14, 2) not null check (very_attractive_from > 0),
    price                numeric(14, 2) check (price > 0), -- null = not known
    date                 date not null, -- of the price and the ranges
    note                 text,
    unique (owner_id, ticker),
    check (expensive_above > reasonable_from
        and reasonable_from > attractive_from
        and attractive_from > very_attractive_from)
);
```

## Contract

The screen (006-02) is built against this, so a change here needs a change there. Every write returns the whole list.

| Request | Body | Answer |
| --- | --- | --- |
| `GET /api/stock-ranges` | | 200 list |
| `POST /api/stock-ranges` | a stock | 201 list; 409 when the ticker is already there |
| `PUT /api/stock-ranges/{id}` | a stock | 200 list; 404; 409 when another row has the ticker |
| `DELETE /api/stock-ranges/{id}` | | 200 list; 404 |

```json
{
  "stocks": [
    { "id": "…", "ticker": "AAA", "currency": "USD", "expensiveAbove": 200.00, "reasonableFrom": 180.00,
      "attractiveFrom": 160.00, "veryAttractiveFrom": 140.00, "price": 170.00, "assessment": "ATTRACTIVE",
      "date": "2026-12-30", "note": "Invented example" }
  ]
}
```

- `stocks` are sorted by ticker. The body of a write is the same object without `id` and `assessment`.
- `assessment` is `EXPENSIVE` above `expensiveAbove`, `REASONABLE` from `reasonableFrom`, `ATTRACTIVE` from `attractiveFrom`,
  `VERY_ATTRACTIVE` from `veryAttractiveFrom`, and `INVESTIGATE` below it. A price equal to `expensiveAbove` is
  still reasonable. It is null without a price.
- `price`, `assessment` and `note` can be null; every other field is always present.
- 400 for: a ticker other than 1 to 15 of `A–Z`, `0–9`, `.` and `-`, starting with a letter or a digit; a currency other
  than three capital letters; a limit or price not above 0, with more than 2 decimals or 12 digits before them; limits
  that do not go down; a date in the future or outside the years 1 to 9999; a note over 500 characters.

## Steps

1. [ ] Migration, entity and repository, every query filtered by `ownerId`
2. [ ] The assessment as a pure function → verify: unit tests just above, at and just below each of the four limits, and
   without a price
3. [ ] The four endpoints. Every write first takes `PortfolioService.lock`, as the history does
   → verify: a test for every rule in the contract
4. [ ] Two additions of the same ticker at the same time (`Parallel`) → verify: one 201, one 409, one row, no 500
5. [ ] Test every endpoint as a second user → verify: foreign rows never appear or change, a foreign id gives 404, and
   both users can have the same ticker
6. [ ] A date just after midnight in Prague, while it is still the previous day in UTC → verify: today in Prague is accepted
7. [ ] Regenerate `frontend/src/api/schema.d.ts` → verify: only `price`, `assessment` and `note` are nullable
8. [ ] Update the docs: the table, the calculation, the endpoints and the decision about the LLM in `docs/ARCHITECTURE.md`,
   the package `stock` in `CLAUDE.md`, and one saved range in what the native build has to prove (notes of 002-01)

## Notes

- A price of a stock is not an amount in CZK, so `rate.Currency` with its three values does not fit. The currency is only a
  label here.
- One date covers the price and the ranges, because both come from the same assessment. Whoever changes only the price by
  hand decides whether to move the date.
