# 004 Portfolio — master plan

- **Status:** Done
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

The Portfolio and EUR tabs are no longer needed: all lines are in one list, EUR and BTC convert themselves, and
totals per type and overall are right.

## Scope

In: portfolio lines, automatic EUR and BTC rates, purchase log, share of each type.
Out: individual stocks with live prices, selling, taxes, other currencies.

## Sub-plans, in order

1. [Exchange rates](01-rates.md)
2. [Portfolio API](02-portfolio-api.md)
3. [Portfolio screen](03-portfolio-screen.md)

## Done when

The same lines entered in the spreadsheet and the app give the same total when both use the same rates. Checked on
2026-12-28 with the real portfolio through the API: every type total, the quantity from the purchase log and the grand
total were identical. The numbers are not in this repo.
