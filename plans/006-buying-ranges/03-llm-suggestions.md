# 006-03 Suggestions from an LLM

- **Status:** Planned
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
   Když cenu nenajdeš, napiš null. Neodhaduj ji.
2. Urči čtyři hranice v měně, ve které se akcie obchoduje. Každá musí být nižší než předchozí:
   expensiveAbove: nad ní je akcie drahá
   reasonableFrom: od ní je cena rozumná
   attractiveFrom: od ní je cena atraktivní
   veryAttractiveFrom: od ní je cena velmi atraktivní, pod ní stojí za to prověřit větší nákup
3. Na konec odpovědi dej jeden blok kódu s JSON přesně v tomto tvaru, jeden objekt pro každou akcii.
   Čísla mají nejvýš dvě desetinná místa, date je den, ze kterého je cena, a note má nejvýš 300 znaků:

[{"ticker": "AAA", "currency": "USD", "expensiveAbove": 200, "reasonableFrom": 180, "attractiveFrom": 160,
  "veryAttractiveFrom": 140, "price": 170, "date": "2026-12-30", "note": "Proč zrovna tato pásma"}]
```

## Steps

1. [ ] The prompt as a pure function of the date and the tickers → verify: a unit test; it holds tickers only, no amounts,
   notes or anything from the portfolio
2. [ ] Copy it with one press → verify: when the browser refuses the clipboard, the prompt appears in a field to copy by
   hand
3. [ ] Read the answer: the first `[` followed by `{`, up to the last `]` with which it is valid JSON
   → verify: unit tests for a code block, the bare JSON, text before and after it, a source mark such as `[1]` on both
   sides, an answer that was cut off, and one without data
4. [ ] Check every stock with the rules of the form from 006-02, and show the problem at that stock. The others can still be
   saved → verify: limits in the wrong order, a missing field, a number written as text, three decimals, a date in the
   future, the same ticker twice
5. [ ] Show the result before saving. A stock that is already saved shows its old values, note included, next to the new
   ones. Each stock is saved by a call of its own; a saved one leaves the preview, a failed one stays with its error
   → verify: with the backend stopped in the middle, a second press saves the rest and nothing twice
6. [ ] Above the preview: "Odhad jazykového modelu, ne investiční doporučení. Ceny si ověřte."
7. [ ] **Manual:** the owner tries the prompt with the LLM they use, on a phone and on a computer, with one stock and with
   several → verify: the answer is read without editing it, and the prices match another source

## Notes

- On a phone, the browser can throw the page away while the owner is in the other app. The answer holds the tickers
  itself, so the second field works without the first one.
- The pasted text counts as unsaved (`data-unsaved`), so coming back to the page does not reload the list under it.
- The answer is foreign text. It is shown as plain text, and links in a note stay text.
- A number that does not fit is refused, not rounded: the browser never computes money.
