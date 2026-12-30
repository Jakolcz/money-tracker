# 006-03 Suggestions from an LLM

- **Status:** In Progress
- **Created:** 2026-12-30
- **Updated:** 2026-12-30

## Goal

Ranges for several stocks at once get from an LLM into the app without retyping a number.

## Context

Frontend only. On the Pásma screen (006-02):

1. "Navrhnout pomocí AI" opens a field with tickers, filled with the saved ones, and "Zkopírovat zadání".
2. The owner pastes the prompt into their LLM and copies its whole answer.
3. The answer goes into a second field. The app finds the data in it and shows what it would save.
4. "Uložit" saves the stocks through the endpoints from 006-01.

## The prompt

A draft, to be tuned in step 7. The fields have the names from the contract, so the answer needs no translation.

```text
Dnes je {datum}. Navrhni cenová pásma pro nákup těchto akcií: {tickery}.

1. Pro každou akcii najdi na internetu poslední cenu, výsledky, výhled a obvyklé ocenění.
   Když cenu nenajdeš, napiš u price null a do date dnešní datum. Cenu neodhaduj.
2. Urči čtyři hranice v měně, ve které se akcie obchoduje. Měnu napiš jako třípísmenný kód ISO a všechny ceny
   v její hlavní jednotce, například v librách (GBP), ne v pencích. Každá hranice musí být nižší než předchozí:
   expensiveAbove: nad ní je akcie drahá
   reasonableFrom: od ní výš je cena rozumná
   attractiveFrom: od ní výš je cena atraktivní
   veryAttractiveFrom: od ní výš je cena velmi atraktivní, pod ní stojí za to prověřit větší nákup
3. Na konec odpovědi dej jeden blok kódu s JSON přesně v tomto tvaru, jeden objekt pro každou akcii.
   Čísla mají nejvýš dvě desetinná místa, date je den, ze kterého je cena, a note má nejvýš 300 znaků:

[{"ticker": "AAA", "currency": "USD", "expensiveAbove": 200, "reasonableFrom": 180, "attractiveFrom": 160,
  "veryAttractiveFrom": 140, "price": 170, "date": "2026-12-30", "note": "Proč zrovna tato pásma"}]
```

## Steps

1. [x] The prompt as a pure function of the date and the tickers → verify: a unit test; it holds tickers only, no amounts,
   notes or anything from the portfolio
2. [x] Copy it with one press → verify: when the browser refuses the clipboard, the prompt appears in a field to copy by
   hand
3. [x] Read the answer: every list in it, each from a `[` followed by `{` up to the last `]` with which it is valid JSON. When a
   part of the data was not read, say so; the stocks that were read can still be saved
   → verify: unit tests for a code block, the bare JSON, text before and after it, a source mark such as `[1]` on both
   sides, one block per stock, a source mark between two blocks, a good block followed by a cut-off one, a list
   followed by an object without one, an answer that was cut off, one with non-breaking spaces, and one without data
4. [x] Check every stock with the rules of the form from 006-02, and show the problem at that stock. The others can still be
   saved → verify: limits in the wrong order, a missing field, a number written as text, three decimals, a date in the
   future, a price in pence, the same ticker twice
5. [x] Show the result before saving. A stock that is already saved shows its old values, note included, next to the new
   ones. Each stock is saved by a call of its own; a saved one leaves the preview, a failed one stays with its error
   → verify: with the backend stopped in the middle, a second press saves the rest and nothing twice
6. [x] Above the preview: "Odhad jazykového modelu, ne investiční doporučení. Ceny si ověřte."
7. [ ] **Manual:** the owner tries the prompt with the LLM they use, on a phone and on a computer, with one stock and with
   several → verify: the answer is read without editing it, and the prices match another source

## Notes

- On a phone, the browser can throw the page away while the owner is in the other app. The answer holds the tickers
  itself, so the second field works without the first one.
- The pasted text counts as unsaved (`data-unsaved`), so coming back to the page does not reload the list under it.
- The answer is foreign text. It is shown as plain text, and links in a note stay text.
- A number that does not fit is refused, not rounded: the browser never computes money.
- The rules are shared by turning the answer into what would be typed: `readAnswer` gives `checkStock` texts, with a comma for the
  decimal dot. The digits are taken from the JSON as it is written, because as JavaScript numbers `1e3` would become 1000
  and `170.000000000000001` would become 170. `1e3` and a number in quotes are refused.
- The form cannot hold a malformed date, the answer can, so `readAnswer` checks that too. A missing field is a problem even
  where null is allowed, so that a saved price or note does not disappear by omission.
- The prompt asks for one block, but an LLM can give every stock its own, so all lists are read, in their order. A
  stock written as an object without a list is not read, but it is told: there are more `"ticker":` in the text than stocks that
  were read. Then, and when a list is broken, the pasted text and the message stay even after the good stocks are saved.
- London prices are quoted in pence, `GBp`, and Johannesburg ones in cents, `ZAc`. In capitals they would be saved as pounds and
  rands, a hundred times more. `checkStock` refuses them, so the form does too, and the prompt asks for the main unit.
- Some apps copy code with non-breaking spaces, which JSON does not allow. They are read as ordinary ones.
- After "Vynechat", the focus goes to the same button of the nearest stock.
- The API has no versions, so the list is loaded right before every save, as in `saveByHand`. A stock that is not what the
  preview was compared with is not saved; its new values are shown, and the next press saves it. Between that load and the save
  another device can still get in, the same as on the history screen.
- When another device adds the ticker between that load and the `POST`, the server refuses it with 409. The first press after that
  shows what is there now, and only the next one replaces it.
- A prompt pasted together with the answer offers its example `AAA`, too. It can be left out.
- A stock that already has all the suggested values is not sent again. That is how a lost answer does not save twice.
- Added against the plan: "Vynechat" at every stock. Without it, one invented price could be refused only by editing the JSON,
  or by refusing the whole answer. It also decides which of two suggestions for one ticker is used.
- When nothing is left in the preview and everything was read, the field with the answer is emptied. Editing the pasted
  text shows all its stocks again.
- Checked with the in-memory stub at 320, 375 and 1280 px, and at 320 px with the keyboard only: answers in prose with source
  marks, in a code block and as bare JSON, and one without a price.
- Checked against the real backend with locally signed tokens, on a throwaway database, at 375 px: new and replaced stocks in one
  block each, one refused by the app and one by the server, a change from a second device after the preview was shown, the backend
  stopped after the first of four saves and started again, and a save whose answer got lost. The rows in the database matched the
  answer, nothing was there twice, and the stock of a second user did not change.
- The sign-in was stubbed. The browser refused the clipboard, so a successful copy was checked only by a test with a fake
  clipboard. A real phone, a real screen reader and a real LLM were not tried.
