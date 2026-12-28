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
- In the portfolio only the total that is on the screen is stored, because a snapshot cannot be repaired later. The button first
  saves the amounts that were typed and not confirmed. Nothing is stored when any change since the press failed, a deletion
  included, or when a form still holds something. Then the portfolio is loaded once more: when its total is another one, also
  because of a new rate, the screen shows it and asks for another press.
- When the answer to the snapshot gets lost, the screen says that it is not certain whether it was saved.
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
- Adding and correcting by hand loads the history right before it. A day that another device has just added is refused, and so is
  a correction that would delete types which the form did not show. `PUT` alone would overwrite both without a word.
- The growth is given for the time between the first and the last snapshot. The days since the first one go on until today, so they
  are a sentence of their own.
- The import can leave a row in the future. It is not taken for today's, the screen warns about it, and it can only be deleted.
- Dots mark the snapshots that stand apart. Without them, a line over an empty year would look like measured data.
