# 003 Budget — master plan

- **Status:** Done
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

The Plánování tab is no longer needed: a new month starts from the template, lines get ticked off as they are
paid, and the app says how much will be left.

## Scope

In: template, months with history, weekly lines, account balance.
Out: individual transactions, categories, percentage lines, reordering.

## Sub-plans, in order

1. [Budget API](01-budget-api.md)
2. [Budget screen](02-budget-screen.md)

## How the spreadsheet was read

The right half of the tab is taken to mean:

- the first row holds the **current account balance**, typed by hand, not a planned amount
- "Týdnů" is the number of weeks **still to come**; it goes down during the month
- a paid line is set to 0
- the result is the balance minus everything still to be paid

The formulas in [ARCHITECTURE.md](../../docs/ARCHITECTURE.md#calculations) follow from this. With the numbers in
the spreadsheet they give exactly its result.

## Done when

One real month entered in both the spreadsheet and the app gives the same two results. Checked on 2026-12-28 with
a real month through the API: both were identical. The numbers are not in this repo.
