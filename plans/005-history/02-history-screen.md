# 005-02 History screen

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

One look answers: how much is there, how did it change, and how far is the goal.

## Context

Built against the [contract in 005-01](01-history-api.md#contract), with the shared parts from `src/editing`.

## Steps

1. [ ] "Uložit dnešní stav" on the Vývoj and Portfolio screens → verify: the new row appears; saving again on the
   same day says it was overwritten
2. [ ] Summary: latest total, change since last time, total growth in % and CZK, number of days
3. [ ] Line chart (Recharts) over a **true time axis**: the old data is weekly at first and months apart later, so evenly
   spaced points would distort it. The goal is a horizontal line. Load the library only on this screen, because the app is
   already at Vite's 500 kB warning → verify: points sit at the right dates; the other screens do not load it
4. [ ] Goal form (amount and date) with progress, amount missing and days left
   → verify: states for no goal, reached, and date passed
5. [ ] Table of snapshots, newest first, with change and change %; a row opens to its totals per type, if it has any;
   add, edit and delete by hand, with a confirmation for delete
   → verify: readable at 375 px; gains and losses differ by sign, not only by colour
