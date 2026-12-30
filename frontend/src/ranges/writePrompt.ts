/** What the owner takes to an LLM of their choice. It leaves the app, so it holds nothing about them but the tickers. */
export const writePrompt = (date: string, tickers: string[]) => `Dnes je ${date}. Navrhni cenová pásma pro nákup těchto akcií: ${tickers.join(', ')}.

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
`
