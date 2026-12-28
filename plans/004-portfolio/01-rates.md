# 004-01 Exchange rates

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

The `rate` table always holds the latest known CZK price of 1 EUR and 1 BTC.

## Context

Both sources answered without a key on 2026-12-28:

| | Request | Fields |
| --- | --- | --- |
| EUR | `https://api.cnb.cz/cnbapi/exrates/daily?lang=EN` | `rates[]`: `currencyCode`, `rate`, `amount`, `validFor` |
| BTC | `https://coinmate.io/api/ticker?currencyPair=BTC_CZK` | `error`, `data.last`, `data.timestamp` (seconds) |

ČNB publishes once per working day around 14:30, so the EUR rate can be several days old over holidays.
Its `rate` is the price of `amount` units: divide.

## Schema

`V2__rate.sql`:

```sql
create table rate (
    currency text primary key check (currency in ('EUR', 'BTC')),
    czk      numeric(18, 8) not null check (czk > 0),
    valid_at timestamptz not null
);
```

## Steps

1. [ ] Add `quarkus-rest-client-jackson` and `quarkus-scheduler`, and one client per source with timeouts of a
   few seconds → verify: parsing tests against saved sample responses; tests never call the internet
2. [ ] Refresh both every hour, starting right after boot, each on its own
   → verify: when one source fails, the other is still saved, the old value stays and a warning is logged
3. [ ] Reject nonsense: `error: true`, a missing currency, zero or negative → verify: the old value stays
4. [ ] Turn the scheduler off in tests
