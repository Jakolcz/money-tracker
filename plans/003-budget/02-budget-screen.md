# 003-02 Budget screen

- **Status:** Done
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
5. [x] Hint on an unpaid income line: "Až peníze přijdou, zaškrtněte řádek" → verify: it disappears when ticked
6. [x] Template at `/rozpocet/sablona`, using the same list without paid and balance
7. [x] Previous and next month links → verify: past months open and stay editable
8. [x] Failed saves show a message and keep what was typed → verify: with the backend stopped
9. [x] Check at 375 px, with keyboard only, and with a screen reader's labels on every input
10. [x] Replace the hand-written types in `src/budget/api.ts` with the generated ones, and go through steps 1 to 9
   again with the real backend

## Notes

- Everything was checked against the real backend with locally signed tokens, on a throwaway database: a new user's way
  to a first month, all edits, a second tab with other changes, and the backend stopped in the middle of an edit. For a
  month with nine lines the result and the amount left matched a separate calculation. The sign-in itself was stubbed.
- Tests use an in-memory stub of the contract, `src/budget/stubApi.ts`.
- Calls go out one at a time. Every answer holds the whole budget, so of two calls on the way at once the one that
  arrives last could hide the other change. The body of a call is built when its turn comes, from the last answer.
- "Týdnů v měsíci" can be changed in a month too, otherwise a month with five weeks could not be planned. Lowering it
  lowers the weeks to come with it. It sits below the lines, because on a phone it would push them down.
- A line has a choice of Výdaj or Příjem, and its amount is typed without a sign. With a signed amount, typing over an
  expense turned it into an income. A typed minus is refused with a message, because either reading would be a guess.
  The balance keeps its sign, and a ± button, because the number keyboard of an iPhone has no minus.
- Every API call ends after 15 seconds, counted from its turn and including the wait for the Clerk token. The calls
  waiting behind it then fail at once.
- The budget is loaded again when the page becomes visible. With something unsaved it is loaded before the next save
  instead. Both keep an old tab from undoing changes made on another device.
- After a failure that is not a 4xx, a new line may have been saved. The list is loaded before it can be sent again.
- If loading it again fails, a note says that the numbers may be old.
- Unsaved text lives only as long as the screen is open. It survives failed saves and loading the data again, but not a
  reload of the page or an expired sign-in. Keeping it in the browser's storage was tried and removed: amounts would
  stay there after signing out, and restored drafts got in the way of newer data.
- An edit sends only the changed fields, on top of the line as the server has it now.
- A line planned as 0 has no sign, so nothing is preselected and another amount asks for Výdaj or Příjem.
- Leaving with something unsaved asks first. The router was switched to `createBrowserRouter` for this, because
  `useBlocker` needs it.
- A tick raises the total until the balance is updated too, so the bar on top asks to check it. Uložit without a change
  confirms that the balance is right; it sends nothing, because the number shown may be old.
- `happy-dom` was added for tests, because the typed text and the focus exist only in a DOM.
- `GET /api/budgets` is not used by this screen: the links go to the previous and next month, existing or not.
