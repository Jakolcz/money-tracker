# 006 Buying ranges — master plan

- **Status:** In Progress
- **Created:** 2026-12-30
- **Updated:** 2026-12-30

## Goal

For each stock the owner follows, the app remembers at which prices it is expensive, reasonable or worth buying, and shows
where its last known price falls. An LLM suggests the ranges; the owner checks and saves them.

## Scope

In: a list of stocks with five ranges, a price with its date and a note; editing by hand; a ready prompt for any LLM, and
reading its answer.
Out: calling an LLM from the app, live prices, older versions of the ranges, alerts, a link to portfolio lines.

## Sub-plans, in order

1. [Buying ranges API](01-ranges-api.md)
2. [Buying ranges screen](02-ranges-screen.md)
3. [Suggestions from an LLM](03-llm-suggestions.md)

After 02 the feature is already useful with ranges typed by hand.

## The ranges

Four limits describe all five ranges, so there can be no gap or overlap between them. With the limits 200, 180, 160 and
140:

| Range | Price | On the screen |
| --- | --- | --- |
| Expensive | above 200 | Drahá |
| Reasonable | 180 to 200 | Rozumná |
| Attractive | from 160, below 180 | Atraktivní |
| Very attractive | from 140, below 160 | Velmi atraktivní |
| Investigate aggressive buying | below 140 | Prověřit větší nákup |

## Decided

- **The LLM is reached by copy and paste** (owner, 2026-12-30). The app writes the prompt, the owner takes it to the LLM they
  already use and pastes the answer back. It costs nothing, needs no key on the server, and works with any LLM.
  Not chosen: calling the Claude API from the backend. It is paid per use, estimated at $0.15 to 0.40 per stock with web
  search (not measured), and a call can take longer than the 15 seconds the frontend waits.
- **Nothing is saved without being seen.** The answer of an LLM can contain an invented price, so it is shown first.
- **The price is the one from the day of the assessment**, always shown with its date. Live prices of individual stocks
  stay [decided against](../BACKLOG.md).
- **One row per stock.** New ranges replace the old ones.
- **The stocks are a list of their own**, not portfolio lines: a line there can be a whole account, and a followed stock does
  not have to be owned.

## Rules for this plan

This repo is public, and the stocks the owner follows are private. Tests, examples and screenshots use invented tickers
(`AAA`, `BBB`) and round numbers.

## Done when

The owner has taken one prompt with several of their stocks to their LLM, pasted the answer, and the saved ranges match it.
