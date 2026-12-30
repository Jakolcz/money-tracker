# 007 Individual stocks — master plan

- **Status:** Planned
- **Created:** 2026-12-30
- **Updated:** 2026-12-30

## Goal

A stock line can be kept in two ways: as one typed total, as today, or as a list of individual stocks whose values add
up to the total. The list comes from a portfolio exported from Yahoo Finance, so nobody types it.

## Scope

In: upload of the Yahoo Finance export (CSV), stocks with quantity, price and value in CZK, USD as a currency.
Out: live prices, adding or editing single stocks by hand, purchase prices and gains, dividends, taxes, single stocks
in the history, other markets than the US and Prague, and a link to the [buying ranges](../006-buying-ranges/MASTER-PLAN.md).

## How it works

1. The user exports the portfolio in Yahoo Finance and uploads the file to a line of the type Akcie.
2. The app adds up the purchases and sales of every symbol and stores one row per symbol: quantity, price, date of
   the price. The typed amount of the line is replaced by the sum of the rows.
3. The next upload replaces all rows of that line. Without an upload, quantities and prices stay as they were; only the
   USD rate moves.

Lines without an uploaded file work exactly as before. Two exported portfolios are two lines.

## Decisions

| Decision | Why | Not chosen |
| --- | --- | --- |
| **Prices come from the file** | The export has the current price and its date in every row, for all markets. No key, no cost, nothing that can break at night | A price service. Live prices were [decided against](../BACKLOG.md), and a service would need an account, a key and a free plan that covers Prague |
| **One row per symbol**, not per purchase | Enough for the value. Yahoo keeps the purchases, and every later export contains them again, so nothing is lost | Storing every purchase: more rows, and rules for matching sales with purchases that nobody asked for |
| **An upload replaces everything** | The file is always the whole portfolio. Uploading it twice changes nothing | Merging: a stock sold and removed in Yahoo would stay for ever |
| **Typed or listed, never both** | A typed total next to the stocks would count them twice. The upload sets the amount to 0 and the API refuses another one | `amount` plus stocks, as with purchases |
| **What the app does not know is refused** | A stock left out silently makes the total wrong. The answer names the row | Skipping rows |
| **History keeps totals per type only** | Past quantities can be worked out from a later export and past prices are public, unlike the totals of typed lines | One row per stock in every snapshot |

## Sub-plans, in order

1. [US dollar](01-usd.md)
2. [Holdings API](02-holdings-api.md)
3. [Holdings screen](03-holdings-screen.md)

## Done when

The owner's real export is uploaded in the local app, and for every symbol the quantity, the price and the value in its
own currency match what Yahoo Finance shows. The total of the line is their sum at the ČNB rate. The file stays in
`private/`, and no symbol or number from it gets into this repo.
