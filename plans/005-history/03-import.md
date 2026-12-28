# 005-03 Import from the spreadsheet

- **Status:** Planned
- **Created:** 2026-12-28
- **Updated:** 2026-12-28

## Goal

All old snapshots and EUR purchases are in production, once, under the owner's account.

## Context

One person needs this one time, so it is a script run by hand, not a feature. The spreadsheet, the script and
its output stay in `private/`, which is git-ignored.

One purchase row has a typo in its year (2034 instead of 2024). The script corrects it.

## Steps

1. [ ] Create the EUR line in the app, currency EUR and amount 0. The purchases will fill it
2. [ ] Export the spreadsheet as `private/penize.xlsx` and save this as `private/import.py`
   (needs `pip install openpyxl`):

   ```python
   """Usage: python import.py penize.xlsx <clerk-user-id> <eur-line-id> > import.sql"""
   import sys
   from datetime import datetime
   from decimal import Decimal
   from uuid import UUID

   import openpyxl

   path, owner, eur_line = sys.argv[1:]
   UUID(eur_line)
   assert owner.replace("_", "").isalnum(), "unexpected user id"
   book = openpyxl.load_workbook(path, data_only=True)


   def rows(sheet, columns):
       for row in book[sheet].iter_rows(min_row=2, max_col=columns, values_only=True):
           if row[0] and row[1]:
               yield row


   print("begin;")
   for date, total in rows("Vývoj", 2):
       assert date <= datetime.now(), f"Vývoj has a date in the future: {date:%Y-%m-%d}"
       print(f"insert into snapshot (owner_id, date, total_czk) values ('{owner}', '{date:%Y-%m-%d}', {total:.2f});")
   for date, czk, rate in rows("EUR", 3):
       if date.year == 2034:
           date = date.replace(year=2024)
       quantity = Decimal(str(czk)) * Decimal(str(rate))
       print(
           "insert into purchase (portfolio_item_id, date, czk, quantity) "
           f"values ('{eur_line}', '{date:%Y-%m-%d}', {czk:.2f}, {quantity:.8f});"
       )
   print("commit;")
   ```

3. [ ] Run the result against the local database with
   `psql -v ON_ERROR_STOP=1` → verify: 79 snapshots and 50 purchases, or more if rows were added since; the sum of
   purchases equals "Výsledek" in the EUR tab; total growth in the app equals "Celkový růst" in Vývoj
4. [ ] Take a backup ([002-04](../002-deployment/04-backups.md)), then run it in production → verify: same checks
5. [ ] Delete the exported files from `private/` and archive the spreadsheet

## Notes

- The percentages in the spreadsheet are wrong from August 2025 on, so compare the totals and the differences.
- Imported snapshots have no totals per type. A date in the future would count as the latest snapshot, so the script
  refuses it.
- Everything is one transaction, so an error leaves nothing behind. Running it twice fails on the first
  snapshot that already exists.
