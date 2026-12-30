# 007-03 Holdings screen

- **Status:** Planned
- **Created:** 2026-12-30
- **Updated:** 2026-12-30

## Goal

Updating all stocks is: export in Yahoo Finance, choose the file, see the new total.

## Context

Built on the [contract in 007-02](02-holdings-api.md#contract). A line with holdings behaves much like one with purchases:
its number is text instead of a field, and the details open below it.

The browser only reads the file as text and sends it. It does not look inside.

## Steps

1. [ ] Lines of the type Akcie in CZK get "Nahrát export z Yahoo Finance", a plain file field. Next to it: the typed amount
   will be replaced by the sum of the stocks → verify: the same file can be chosen twice in a row; it works with the
   keyboard only
2. [ ] After the upload the line shows its value as text and "Akcie (2) ▾". Opened, it lists symbol, quantity, price in
   its currency, and value in CZK → verify: all numbers come from the API; readable at 320 px
3. [ ] The line says how old its prices are: "Ceny z 28. 12. 2026", the oldest date in the list. When it is more than 7 days
   old, the bar on top says it too, as with an old rate → verify: "Uložit dnešní stav" is not pressed over old prices
   without a warning on the screen
4. [ ] A refused file is explained in Czech, with the row and the symbol. `ApiError` must keep the body of the answer for
   that; other errors keep their texts → verify: one text for every `problem`, and the old list stays
5. [ ] The pencil on such a line changes name, type and note. The amount is missing and the currency is locked, with the
   reason → verify: saving a new name does not send an amount
6. [ ] An amount typed before the upload is dropped by it. One typed on another device is not sent and the line says why;
   extend `otherMeaning` in `LineRow` → verify: a test for both
7. [ ] A missing USD rate is named. `missingRates` and `oldRates` in `PortfolioView` look at the currency of the line, which
   is CZK here, so they must look at the holdings → verify: "chybí kurz USD", never "chybí kurz CZK"
8. [ ] Deleting such a line mentions its stocks in the question, as it does with purchases
9. [ ] Go through steps 1 to 8 with the real backend, and then the check from the [master plan](MASTER-PLAN.md#done-when)
   with the owner's file in `private/`

Tests use `stubApi.ts`. It does not read CSV: a test sets which holdings or which `problem` the next upload answers with.

## Notes
