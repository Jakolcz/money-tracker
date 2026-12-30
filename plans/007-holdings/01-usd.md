# 007-01 US dollar

- **Status:** Planned
- **Created:** 2026-12-30
- **Updated:** 2026-12-30

## Goal

The app knows the CZK price of 1 USD, and a line can be in USD just like in EUR.

## Context

ČNB sends USD in the same answer as EUR, which the app already downloads (checked on 2026-12-30). So there is no new
source, only one more line to read.

Lines and rates share the enum `Currency`. Allowing USD for lines too is less code than forbidding it, and gives USD
accounts with a purchase log for free.

## Schema

`V6__usd.sql`, because [006-01](../006-buying-ranges/01-ranges-api.md) takes V5. Whichever plan is merged first gets the
lower number:

```sql
alter table rate
    drop constraint rate_currency_check,
    add constraint rate_currency_check check (currency in ('EUR', 'USD', 'BTC'));

alter table portfolio_item
    drop constraint portfolio_item_currency_check,
    add constraint portfolio_item_currency_check check (currency in ('CZK', 'EUR', 'USD', 'BTC'));
```

## Steps

1. [ ] Migration and `USD` in `Currency`, after `EUR` → verify: the application starts on a database that already has
   lines and rates
2. [ ] `CnbClient.Daily.euro()` becomes a method that takes the currency, and `RateRefresh` gets a third job for USD. A
   job of its own costs one more request per 15 minutes and keeps the rule that one bad number does not stop the others
   → verify: USD is stored; a missing or nonsense USD keeps its old rate while EUR is saved, and the other way round
3. [ ] Add USD with an invented price to `src/test/resources/rates/cnb.json`. `RateRefreshTest` changes parts of
   that file by their text, so the price must differ from the one of EUR
4. [ ] `PortfolioResourceTest` uses USD as the example of an unknown currency. Use another code there, and add a USD line
   to the tests → verify: a USD line has a value and a purchase log
5. [ ] Regenerate `schema.d.ts`. Add USD to `unitOf` and `UNIT` in `src/amount.ts` (also `$`), to the currency choice
   in `LineForm` and to `CURRENCIES` in `src/portfolio/stubApi.ts`
   → verify: `100 $` and `100 USD` are read in a USD line and refused in a EUR line; four choices fit at 320 px
6. [ ] ARCHITECTURE: USD in the table `rate`, the table `portfolio_item` and the text about average prices where EUR and
   BTC are named. BACKLOG: "More currencies" now means others than USD

## Notes
