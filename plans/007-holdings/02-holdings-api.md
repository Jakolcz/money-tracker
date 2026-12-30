# 007-02 Holdings API

- **Status:** Planned
- **Created:** 2026-12-30
- **Updated:** 2026-12-30

## Goal

An uploaded Yahoo Finance export becomes the list of stocks of one line, and the line is worth their sum.

## The file

Read from a real export on 2026-12-30. One row per purchase or sale, comma separated, with a header:

```
Symbol,Current Price,Date,Time,Change,Open,High,Low,Volume,Trade Date,Purchase Price,Quantity,Commission,High Limit,Low Limit,Comment,Transaction Type
ABC,50.0,2026/12/28,16:00 EST,0.5,49.5,50.5,49.0,1000,20260105,40.0,12.0,,,,,BUY
ABC,50.0,2026/12/28,16:00 EST,0.5,49.5,50.5,49.0,1000,20260601,45.0,2.0,,,,,SELL
XYZ.PR,120.0,2026/12/29,11:00 CET,1.0,119.0,121.0,118.0,500,20250310,90.0,100.0,,,,,BUY
```

- Used columns, found by name: `Symbol`, `Current Price`, `Date`, `Quantity`, `Transaction Type`. The price and its
  date are the same in all rows of a symbol, so the first row is used.
- Quantity = Σ BUY − Σ SELL. A sale has a positive quantity in the file. A symbol that ends at 0 is left out.
- **There is no currency in the file.** It follows from the symbol: `ABC` and `ABC-B` are US, so USD; `ABC.PR` is Prague,
  so CZK. Anything else (`ABC.DE`, `ABC.L`, `EURUSD=X`, `BTC-USD`) is refused, because London, for example, quotes
  in pence and a guess would be wrong a hundred times over.
- `Comment` is free text and can hold commas, quotes and line breaks.

Not seen in the real file, so refused until somebody has an example: cash rows, watched symbols without a quantity,
other transaction types, an empty price.

## Schema

`V7__holding.sql`, or the next free number:

```sql
create table holding (
    id                uuid primary key default uuidv7(),
    portfolio_item_id uuid not null references portfolio_item on delete cascade,
    symbol            text not null,
    currency          text not null check (currency in ('CZK', 'USD')),
    quantity          numeric(18, 8) not null check (quantity > 0),
    price             numeric(15, 8) not null check (price > 0), -- per share, in the currency
    price_date        date not null,
    unique (portfolio_item_id, symbol)
);
```

## Calculation

- value(holding) = quantity × price × rate, rounded to 2 decimals; the rate of CZK is 1
- value(line with holdings) = Σ value(holding)
- Without a rate, the holding and its line have no value and there is no total, as everywhere else

## Contract

| Request | Body | Answer |
| --- | --- | --- |
| `PUT /api/portfolio/items/{id}/holdings` | `{ "csv": "Symbol,Current Price,…" }` | 200 portfolio; 409 when the line is not in CZK |
| `PUT /api/portfolio/items/{id}` | as before | also 409 when the line has holdings and `currency` is not CZK or `amount` is not 0 |

Every line gets the field `holdings`, empty for lines without them, ordered by symbol. With USD at 20.00 and the file
above, uploaded to a line with any typed amount:

```json
{ "id": "…", "name": "Akcie", "currency": "CZK", "amount": 0, "note": null, "quantity": 0, "value": 22000.00,
  "averagePrice": null, "purchases": [], "holdings": [
    { "symbol": "ABC", "currency": "USD", "quantity": 10, "price": 50.00, "priceDate": "2026-12-28", "value": 10000.00 },
    { "symbol": "XYZ.PR", "currency": "CZK", "quantity": 100, "price": 120.00, "priceDate": "2026-12-29", "value": 12000.00 } ] }
```

A file that cannot be used changes nothing and gives a 400 that says why:

```json
{ "problem": "UNKNOWN_MARKET", "row": 12, "symbol": "ABC.DE" }
```

| `problem` | When | `row`, `symbol` |
| --- | --- | --- |
| `NOT_AN_EXPORT` | A used column is missing, or no stock is left | null |
| `UNKNOWN_MARKET` | The currency cannot be told from the symbol | both |
| `UNREADABLE_ROW` | Quantity, price, date or transaction type is missing, makes no sense or does not fit the column; the date is in the future | both |
| `SOLD_TOO_MUCH` | More sold than bought | `symbol` |

`row` counts rows of the table with the header as 1, as a spreadsheet shows them. A missing `csv` or one over
1,000,000 characters is the usual 400 without `problem`. 404 for an unknown line and for someone else's.

There is no request for removing the holdings. Whoever wants to go back to a typed total deletes the line and adds a new
one.

## Steps

1. [ ] Read the file in a pure function from text and today's date to a list of positions. For the CSV use
   `tools.jackson.dataformat:jackson-dataformat-csv`; its version comes with the Quarkus BOM. Check numbers with a pattern
   before making a `BigDecimal`, because of absurd exponents; round prices to 8 decimals
   → verify: unit tests for the example, fractions, a symbol sold completely, a comment with a comma, a quote and a line
   break, columns in another order, and every `problem`
2. [ ] Migration, entity `Holding` and the calculation in `PortfolioLine`
   → verify: unit tests for both currencies, rounding of every holding before the sum, and a missing USD rate
3. [ ] `holdings` in the answer, still read by the one query in `PortfolioRepository.items`
   → verify: the example from the contract is a test; a line with purchases and one with holdings are both complete
4. [ ] The upload: lock, find the line, delete the old holdings, store the new ones, set `amount` to 0
   → verify: a second upload replaces the first, the same file twice changes nothing, a refused file keeps the old
   holdings and the old amount
5. [ ] The new 409 in `PUT /portfolio/items/{id}` → verify: name, type and note can still change; an amount sent by an old
   tab is refused; an upload and a change of the currency at the same time cannot leave a EUR line with holdings
6. [ ] Second user → verify: 404 and unchanged holdings
7. [ ] History → verify: a snapshot of today contains the value of the holdings
8. [ ] Regenerate `schema.d.ts`, including the body of the 400. `holdings` is a required field, so `stubApi.ts` and the lines
   in the frontend tests need `holdings: []` in the same pull request, otherwise the type check fails
9. [ ] ARCHITECTURE: data model, calculations, API, and prices from the file under Decisions

## Watch out

- Hibernate cannot fetch two `List`s in one query. Make `holdings` a `Set` with `@OrderBy("symbol")`. The rows do not
  multiply, because purchases need a line that is not in CZK and holdings one that is.
- Hibernate inserts before it deletes, which breaks the unique symbol on the second upload. Delete the old rows with a
  statement, as `deletePurchase` does, and do not touch `item.getHoldings()` before that: the answer would show the
  old list.
- "Today" comes from the injected `Clock`. `addPurchase` in the same class still asks the system directly; leave it.
- The native image is first built in [002-01](../002-deployment/01-native-image.md). An upload belongs to its checks,
  because the CSV library is new.

## Notes
