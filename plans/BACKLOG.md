# Backlog

Ideas that are not planned. When work starts on one, write a plan and remove it from here.

- **Snapshot breakdown.** Store totals per type with every snapshot, for a chart of how the portfolio's
  composition changed. It cannot be reconstructed later, so decide before regular use starts.
- **Reordering budget lines.** Lines keep the order they were added in.
- **More currencies and coins.** Each needs a rate source and a change of the currency check in the database.
- **Bank balance import.** Fill the budget balance and cash lines from the bank's API or export.
- **Shared household.** Several people working on the same data. Would replace `owner_id` with a workspace.
- **Data export and account deletion in the app.** Needed before opening sign-up to strangers.
- **Restricted deploy from GitHub Actions.** Today the backend is deployed by two commands over SSH.

Decided against: stock tax calculation, percentage budget lines, live prices of individual stocks.
