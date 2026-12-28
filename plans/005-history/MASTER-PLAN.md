# 005 History and goal — master plan

- **Status:** In Progress
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

The Vývoj tab is no longer needed: saving today's total is one click, the whole history since 2023 is in the
chart, and progress towards one goal is visible.

## Scope

In: snapshots with totals per type, changes and growth, one goal, a one-time import of the old data.
Out: automatic snapshots (values are typed by hand, so they would repeat old numbers), general import,
a chart of the composition over time.

## Sub-plans, in order

1. [History API](01-history-api.md)
2. [History screen](02-history-screen.md)
3. [Import from the spreadsheet](03-import.md)

## Decided

Snapshots also store totals per type (owner, 2026-12-28), because they cannot be added for past dates later.

The import (005-03) needs the production server and its backups, so it follows after plan 002. Until then this
plan stays In Progress.

## Done when

The history in the app matches the spreadsheet, and the spreadsheet is archived.
