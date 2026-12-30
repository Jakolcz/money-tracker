# 006-02 Buying ranges screen

- **Status:** Done
- **Created:** 2026-12-30
- **Updated:** 2026-12-30

## Goal

One look answers: which of the followed stocks are cheap enough to think about.

## Context

Built against the [contract in 006-01](01-ranges-api.md#contract) with the shared parts from `src/editing`. The closest
example is `src/portfolio`: a line with an id, a form in its place, and `AddNew`.

The screen is called **Pásma** (`/pasma`), not Akcie, because that is already a group in the portfolio.

## Steps

1. [x] Route `/pasma` and a fourth link in the navigation → verify: the four links fit at 320 px
2. [x] List of stocks by ticker: ticker, price with currency and date, and the name of its range. Without a price it says
   "bez ceny" → verify: the range comes from the API and is told by words, not only by colour
3. [x] A row opens to its five ranges ("nad 200,00", "180,00–200,00", …, "pod 140,00") with the current one marked, and
   the note → verify: readable at 375 px; the mark is there for a screen reader too
4. [x] Form to add and edit: ticker (turned into capitals), currency, four limits from the highest, price, date, note. Delete
   with a confirmation → verify: limits that do not go down, a ticker that is already there and a date in the future each
   get their own Czech message at the field
5. [x] Empty state that says what the screen is for
6. [x] A changed or deleted stock on another device, and a failed save → verify: the same behaviour as in the portfolio,
   nothing typed is lost
7. [x] Tests with an in-memory stub of the contract, `src/ranges/stubApi.ts`
8. [x] Go through steps 1 to 6 with the real backend

## Notes

- A row that opens instead of a table with a column per stock: a table does not fit on a phone with more than two stocks.
- `formatAmount` from `src/amount.ts` fits as it is; the currency is written behind the number. `parseUnsigned` reads crowns and leaves
  out a typed `Kč`, so `checkStock` refuses it first. Otherwise 3 500 Kč would be saved as 3 500 USD.
- Everything was checked against the real backend with locally signed tokens, on a throwaway database, at 320, 375 and 1280 px:
  a new user's first stocks, prices at the borders of the ranges and none, the messages from step 4, changes, a new currency, a
  new ticker and deletions from a second device, the backend stopped in the middle of an edit and of an addition, and a second
  user with the same ticker. The rows in the database matched the screen. The sign-in was stubbed. A real phone and a real
  screen reader were not tried.
- Tests use an in-memory stub of the contract, `src/ranges/stubApi.ts`.
- The rules of the form are in `checkStock`, which reads the typed texts and gives back a problem per field. Whether a ticker is
  already in the list is checked by the form, because only there it is a mistake.
- A ticker is typed in any case and saved in capitals. The field asks phones for capitals and does not rewrite what is typed.
- A note over 500 characters is refused with its length. A limit on the field would cut a pasted text without a word.
- A ticker that another device has just added is refused by the server. The list is then loaded, and the next press explains it at
  the field.
- Numbers typed for a stock that got another currency on another device since the form was opened are not sent. The next press
  saves them.
- An error of a failed save is scrolled into view, because this form is higher than a phone. It is done in `EditForm`, so for all
  forms.
- There is no total to keep on top, so only the messages stay there: a stock deleted elsewhere, and data that may be old.
- After closing the form of a line deleted elsewhere, the focus got lost with its button. Fixed in `useLineEditor`, so also for the
  other screens.
