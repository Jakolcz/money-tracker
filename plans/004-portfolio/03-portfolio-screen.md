# 004-03 Portfolio screen

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

Updating the whole portfolio takes a minute: open, overwrite a few numbers, see the new total.

## Context

Built against the [contract in 004-02](02-portfolio-api.md#contract), in the style of the budget screen: the same form
fields, the same handling of errors, of unsaved text and of an old tab.

## Steps

1. [ ] Lines grouped by type (Akcie, Krypto, Nemovitosti, Cash, Dluhopisy) with subtotals and the grand total on
   top → verify: totals come from the API
2. [ ] Edit an amount directly in the list; Enter saves and moves to the next line
   → verify: ten lines updated using only the keyboard
3. [ ] Form for a new line and for editing: type, name, currency, amount, note
4. [ ] EUR and BTC lines show quantity, rate and the rate's date. Without a rate they say so, and the total is
   replaced by an explanation → verify: with an empty `rate` table
5. [ ] Purchase log on EUR and BTC lines: date, CZK paid, quantity received, and the average price. Quantity can
   be calculated from a typed rate → verify: adding a purchase raises the line's quantity
6. [ ] Share of each type as a bar next to its subtotal, in plain CSS. It replaces the pie chart from the spreadsheet; five
   bars are easier to compare on a phone, and no chart library is needed before 005
   → verify: readable at 375 px and without telling colours apart
