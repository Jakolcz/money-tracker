# 003-02 Budget screen

- **Status:** In Progress
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

A month can be planned and ticked off on a phone, without touching the spreadsheet.

## Context

Built against the [contract in 003-01](01-budget-api.md#contract). The line with the signed-in user's id on the
Rozpočet screen was only there to prove the sign-in; this screen replaces it. `GET /api/me` stays, because the
token tests use it. The current month is the one in `Europe/Prague`.

## Steps

1. [x] Month view at `/` (current month) and `/rozpocet/:month`: one list with name, planned and remaining
   amount, and a paid checkbox. On top: result, balance, and what will be left
   → verify: totals come from the API and change after each edit
2. [x] A month that does not exist offers "Založit z šablony". An empty template points to the template first
   → verify: a new user gets from nothing to a first month without help
3. [x] Edit in place: name, amount, weekly, note; add and delete lines, with a confirmation for delete. Amounts
   accept a decimal comma and spaces → verify: unit tests for `1 234,50`, `-500` and invalid input
4. [x] Balance field and a "zbývá týdnů" stepper → verify: weekly lines recalculate
5. [x] Hint on an unpaid income line: "Až výplata dorazí, odškrtněte ji" → verify: it disappears when ticked
6. [x] Template at `/rozpocet/sablona`, using the same list without paid and balance
7. [x] Previous and next month links → verify: past months open and stay editable
8. [ ] Failed saves show a message and keep what was typed → verify: with the backend stopped
9. [x] Check at 375 px, with keyboard only, and with a screen reader's labels on every input
10. [ ] Replace the hand-written types in `src/budget/api.ts` with the generated ones, and go through steps 1 to 9
   again with the real backend

## Notes

- Steps 1 to 7 and 9 were checked with an in-memory stub of the contract (`src/budget/stubApi.ts`), in tests and in a
  browser at 320, 375 and 1280 px. Step 8 passed with a simulated network failure and a 500; a stopped backend is left.
- Calls go out one at a time. Every answer holds the whole budget, so of two calls on the way at once the one that
  arrives last could hide the other change. The body of a call is built when its turn comes, from the last answer.
- "Týdnů v měsíci" can be changed in a month too, otherwise a month with five weeks could not be planned. Lowering it
  lowers the weeks to come with it. It sits below the lines, because on a phone it would push them down.
- The amount fields have a ± button: the number keyboard of an iPhone has no minus.
- Leaving with something unsaved asks first. The router was switched to `createBrowserRouter` for this, because
  `useBlocker` needs it.
- `happy-dom` was added for tests, because the typed text and the focus exist only in a DOM.
- `GET /api/budgets` is not used by this screen: the links go to the previous and next month, existing or not.
