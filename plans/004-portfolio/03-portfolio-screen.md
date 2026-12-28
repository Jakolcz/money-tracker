# 004-03 Portfolio screen

- **Status:** Done
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

Updating the whole portfolio takes a minute: open, overwrite a few numbers, see the new total.

## Context

Built against the [contract in 004-02](02-portfolio-api.md#contract), in the style of the budget screen: the same form
fields, the same handling of errors, of unsaved text and of an old tab.

## Steps

1. [x] Lines grouped by type (Akcie, Krypto, Nemovitosti, Cash, Dluhopisy) with subtotals and the grand total on
   top → verify: totals come from the API
2. [x] Edit an amount directly in the list; Enter saves and moves to the next line
   → verify: ten lines updated using only the keyboard
3. [x] Form for a new line and for editing: type, name, currency, amount, note
4. [x] EUR and BTC lines show quantity, rate and the rate's date. Without a rate they say so, and the total is
   replaced by an explanation → verify: with an empty `rate` table
5. [x] Purchase log on EUR and BTC lines: date, CZK paid, quantity received, and the average price. Quantity can
   be calculated from a typed rate → verify: adding a purchase raises the line's quantity
6. [x] Share of each type as a bar next to its subtotal, in plain CSS. It replaces the pie chart from the spreadsheet; five
   bars are easier to compare on a phone, and no chart library is needed before 005
   → verify: readable at 375 px and without telling colours apart
7. [x] Replace the hand-written types in `src/portfolio/api.ts` with the generated ones, and go through steps 1 to 6
   again with the real backend

## Notes

- Everything was checked against the real backend with locally signed tokens, on a throwaway database, at 320, 375 and
  1280 px: a new user's first lines, ten amounts in a row with the backend stopped in the middle, purchases, changes of
  type and currency, changes from a second device, and the state before the first rates. Total, subtotals, shares and
  average prices of 11 lines matched a separate calculation. The sign-in was stubbed. A real phone and a real screen
  reader were not tried.
- Tests use an in-memory stub of the contract, `src/portfolio/stubApi.ts`.
- The parts shared with the budget are in `src/editing`: number fields, forms, adding, the queue with its reloading, and
  the question before leaving. Tests share `src/testScreen.tsx`.
- Amounts are open fields, so there is nothing to switch on before typing. Enter or ✓ sends it and moves the focus
  at once, without waiting for the answer; otherwise a phone would close its keyboard. After the last line the focus goes
  to the total.
- Every line is a form of its own. Phones offer Enter that sends a form only when it holds a single text field.
- An amount is saved only when it is confirmed, never by just leaving the field: half a number could be saved while
  looking into the bank's app. The bar on top counts what is not saved and can send it all, also after an outage.
- All types are in one HTML list. With a list for each, a line that gets another type would lose its form and focus.
- A line with purchases shows its whole quantity as text instead, and only the pencil changes the part outside of the
  purchases. With an open field, typing the whole balance counted the purchases twice. Such a line grows by purchases, so
  the monthly round does not need it.
- An amount typed for a line whose currency changed or whose first purchases came on another device is not sent. The
  line explains it, and the next Enter saves the amount as it is.
- `12.500` is refused with a question, because it can be 12 500 or 12,5. Not in the rate, where a dot means decimals.
- An answer moves the focus only when it is in the part that goes away. Otherwise the rest of a number being typed would
  end up in another field. The same goes for the budget.
- The pencil waits until a save has ended, because the form would hide an amount that turned out not to be saved.
- A rate older than 7 days is named in the bar on top. Over holidays it is a few days old at most.
- The bar on top can grow, so the space kept free when scrolling to a field follows its height (`TotalBar`).
- Numbers over 15 digits are refused, because JavaScript would change them. The database allows 18.
- The suggested quantity has two decimals for EUR and eight for BTC. A quantity typed by hand stays.
