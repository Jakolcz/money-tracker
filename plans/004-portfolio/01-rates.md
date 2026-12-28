# 004-01 Exchange rates

- **Status:** Done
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

1. [x] Add `quarkus-rest-client-jackson` and `quarkus-scheduler`, and one client per source with timeouts of a
   few seconds → verify: parsing tests against saved sample responses; tests never call the internet
2. [x] Refresh both every hour, starting right after boot, each on its own
   → verify: when one source fails, the other is still saved, the old value stays and a warning is logged
3. [x] Reject nonsense: `error: true`, a missing currency, zero or negative → verify: the old value stays
4. [x] Turn the scheduler off in tests

## Notes

- In the test profile the scheduler is off and both addresses point at the test application itself, which plays the
  sources. A test therefore cannot reach the internet even by mistake.
- Both are fetched every 15 minutes, not every hour. When the first fetch fails, EUR and BTC lines have no total until
  the next one.
- The read timeout of the REST client ends with the first byte of the answer, and Quarkus has no setting for a whole
  call. An answer that stopped halfway hung for ever, and one without an end filled the memory. So the clients return
  `Uni`, only for `RateRefresh` to give each call 5 seconds in total. When the time is up, the connection is closed.
- A warning is also logged when an answer is older than the stored rate. A source that keeps sending exactly the stored
  time is not noticed; the date of the rate shows it.
- A rate valid more than an hour in the future is refused too. Because a newer rate is never replaced by an older one,
  a wrong time in one answer would otherwise block every later rate.
- Prices are checked against the limits of the column before the division, which did not finish within 45 seconds for
  `1e500000000`.
- A rate with the same time replaces the stored one, so a correction by the source gets in.
- The time of the EUR rate is midnight in Prague at the start of the day it is valid for.
- The saved sample answers have the real structure and invented prices.
- Checked by hand on 2026-12-28 in dev mode with an empty database: both rates were stored within two seconds of
  the start; again after the change to `Uni`.
