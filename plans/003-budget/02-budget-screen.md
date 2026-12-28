# 003-02 Budget screen

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

A month can be planned and ticked off on a phone, without touching the spreadsheet.

## Context

Built against the [contract in 003-01](01-budget-api.md#contract). The line with the signed-in user's id on the
Rozpočet screen was only there to prove the sign-in; this screen replaces it. `GET /api/me` stays, because the
token tests use it. The current month is the one in `Europe/Prague`.

## Steps

1. [ ] Month view at `/` (current month) and `/rozpocet/:month`: one list with name, planned and remaining
   amount, and a paid checkbox. On top: result, balance, and what will be left
   → verify: totals come from the API and change after each edit
2. [ ] A month that does not exist offers "Založit z šablony". An empty template points to the template first
   → verify: a new user gets from nothing to a first month without help
3. [ ] Edit in place: name, amount, weekly, note; add and delete lines, with a confirmation for delete. Amounts
   accept a decimal comma and spaces → verify: unit tests for `1 234,50`, `-500` and invalid input
4. [ ] Balance field and a "zbývá týdnů" stepper → verify: weekly lines recalculate
5. [ ] Hint on an unpaid income line: "Až výplata dorazí, odškrtněte ji" → verify: it disappears when ticked
6. [ ] Template at `/rozpocet/sablona`, using the same list without paid and balance
7. [ ] Previous and next month links → verify: past months open and stay editable
8. [ ] Failed saves show a message and keep what was typed → verify: with the backend stopped
9. [ ] Check at 375 px, with keyboard only, and with a screen reader's labels on every input
