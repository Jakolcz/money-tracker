# 005-02 History screen

- **Status:** In Progress
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

One look answers: how much is there, how did it change, and how far is the goal.

## Context

Built against the [contract in 005-01](01-history-api.md#contract), with the shared parts from `src/editing`.

## Steps

1. [x] "Uložit dnešní stav" on the Vývoj and Portfolio screens → verify: the new row appears; saving again on the
   same day says it was overwritten
2. [x] Summary: latest total, change since last time, total growth in % and CZK, number of days
3. [x] Line chart (Recharts) over a **true time axis**: the old data is weekly at first and months apart later, so evenly
   spaced points would distort it. The goal is a horizontal line. Load the library only on this screen, because the app is
   already at Vite's 500 kB warning → verify: points sit at the right dates; the other screens do not load it
4. [x] Goal form (amount and date) with progress, amount missing and days left
   → verify: states for no goal, reached, and date passed
5. [x] Table of snapshots, newest first, with change and change %; a row opens to its totals per type, if it has any;
   add, edit and delete by hand, with a confirmation for delete
   → verify: readable at 375 px; gains and losses differ by sign, not only by colour
6. [ ] Replace the hand-written types in `src/history/api.ts` with the generated ones, and go through steps 1 to 5 again
   with the real backend

## Notes

- Steps 1 to 5 were checked with an in-memory stub of the contract, `src/history/stubApi.ts`, at 320, 375 and 1280 px, with
  0, 1, 2, 12, 80 and 500 snapshots. A real phone and a real screen reader were not tried.
- In the portfolio, "Uložit dnešní stav" first saves the amounts that were typed and not confirmed. When one of them fails, or
  a form still holds something, nothing goes into the history and the screen says why. When the total changes
  after that, the answer asks to save again.
- `PUT /snapshots/today` does not tell whether it replaced something, so `saveToday` loads the history right before it.
- The chart starts at 0. The curve is then as high against the goal as the progress says. A goal more than twice as high as
  the highest snapshot is only named above the chart, otherwise it would press the curve into the lower half.
- The goal is named above the chart, not at its line, where the curve would go through the text.
- Recharts is a file of its own (408 kB, 115 kB compressed) that only this screen downloads. A test guards it, and in a
  production build the budget and the portfolio loaded a single script. The main file grew from 508 to 521 kB, so Vite's
  500 kB warning stays; it was there before.
- The table is a list like on the other screens, because three columns with amounts do not fit on a phone. It also serves as the
  text version of the chart.
- The date of a saved row cannot be changed, because the contract has no call for it. Delete it and add another one.
- A day that is already in the list is refused when adding by hand, also when another device has just added it. `PUT` alone
  would overwrite it without a word.
