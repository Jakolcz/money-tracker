# 006-02 Buying ranges screen

- **Status:** Planned
- **Created:** 2026-12-30
- **Updated:** 2026-12-30

## Goal

One look answers: which of the followed stocks are cheap enough to think about.

## Context

Built against the [contract in 006-01](01-ranges-api.md#contract) with the shared parts from `src/editing`. The closest
example is `src/portfolio`: a line with an id, a form in its place, and `AddNew`.

The screen is called **Pásma** (`/pasma`), not Akcie, because that is already a group in the portfolio.

## Steps

1. [ ] Route `/pasma` and a fourth link in the navigation → verify: the four links fit at 320 px
2. [ ] List of stocks by ticker: ticker, price with currency and date, and the name of its range. Without a price it says
   "bez ceny" → verify: the range comes from the API and is told by words, not only by colour
3. [ ] A row opens to its five ranges ("nad 200,00", "180,00–200,00", …, "pod 140,00") with the current one marked, and
   the note → verify: readable at 375 px; the mark is there for a screen reader too
4. [ ] Form to add and edit: ticker (turned into capitals), currency, four limits from the highest, price, date, note. Delete
   with a confirmation → verify: limits that do not go down, a ticker that is already there and a date in the future each
   get their own Czech message at the field
5. [ ] Empty state that says what the screen is for
6. [ ] A changed or deleted stock on another device, and a failed save → verify: the same behaviour as in the portfolio,
   nothing typed is lost
7. [ ] Tests with an in-memory stub of the contract, `src/ranges/stubApi.ts`
8. [ ] Go through steps 1 to 6 with the real backend

## Notes

- A row that opens instead of a table with a column per stock: a table does not fit on a phone with more than two stocks.
- `formatAmount` and `parseUnsigned` from `src/amount.ts` fit as they are; the currency is written behind the number.
