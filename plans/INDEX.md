# Plan index

Each numbered folder holds a `MASTER-PLAN.md` and its sub-plans. How plans work: [CLAUDE.md](../CLAUDE.md#plans).
Ideas nobody has started: [BACKLOG.md](BACKLOG.md).

Status: `Planned`, `In Progress`, `Blocked`, `Done`, `Cancelled`. Keep it in sync with the plan file.

| Plan | Status | Needs | Updated |
| --- | --- | --- | --- |
| **[001 Foundation](001-foundation/MASTER-PLAN.md)** | Done | | 2026-12-28 |
| [001-01 Repo layout and cleanup](001-foundation/01-repo-layout.md) | Done | | 2026-12-28 |
| [001-02 Imperative backend](001-foundation/02-imperative-backend.md) | Done | 001-01 | 2026-12-28 |
| [001-03 Sign-in on the backend](001-foundation/03-backend-auth.md) | Done | 001-02 | 2026-12-28 |
| [001-04 Frontend shell](001-foundation/04-frontend-shell.md) | Done | 001-03 | 2026-12-28 |
| [001-05 Repo safeguards](001-foundation/05-repo-safeguards.md) | Done | 001-01 | 2026-12-28 |
| **[003 Budget](003-budget/MASTER-PLAN.md)** | Done | 001 | 2026-12-28 |
| [003-01 Budget API](003-budget/01-budget-api.md) | Done | 001-03 | 2026-12-28 |
| [003-02 Budget screen](003-budget/02-budget-screen.md) | Done | 001-04, 003-01 | 2026-12-28 |
| **[004 Portfolio](004-portfolio/MASTER-PLAN.md)** | Done | 001 | 2026-12-28 |
| [004-01 Exchange rates](004-portfolio/01-rates.md) | Done | 001-02 | 2026-12-28 |
| [004-02 Portfolio API](004-portfolio/02-portfolio-api.md) | Done | 001-03, 004-01 | 2026-12-28 |
| [004-03 Portfolio screen](004-portfolio/03-portfolio-screen.md) | Done | 001-04, 004-02 | 2026-12-28 |
| **[005 History and goal](005-history/MASTER-PLAN.md)** | In Progress | 004 | 2026-12-28 |
| [005-01 History API](005-history/01-history-api.md) | Done | 004-02 | 2026-12-28 |
| [005-02 History screen](005-history/02-history-screen.md) | Done | 004-03, 005-01 | 2026-12-28 |
| **[006 Buying ranges](006-buying-ranges/MASTER-PLAN.md)** | In Progress | 004 | 2026-12-30 |
| [006-01 Buying ranges API](006-buying-ranges/01-ranges-api.md) | Done | 001-03, 004-02 | 2026-12-30 |
| [006-02 Buying ranges screen](006-buying-ranges/02-ranges-screen.md) | In Progress | 001-04, 004-03, 006-01 | 2026-12-30 |
| [006-03 Suggestions from an LLM](006-buying-ranges/03-llm-suggestions.md) | Planned | 006-02 | 2026-12-30 |
| **[007 Individual stocks](007-holdings/MASTER-PLAN.md)** | Planned | 004 | 2026-12-30 |
| [007-01 US dollar](007-holdings/01-usd.md) | Planned | 004-03 | 2026-12-30 |
| [007-02 Holdings API](007-holdings/02-holdings-api.md) | Planned | 005-01, 007-01 | 2026-12-30 |
| [007-03 Holdings screen](007-holdings/03-holdings-screen.md) | Planned | 007-02 | 2026-12-30 |
| **[002 Deployment](002-deployment/MASTER-PLAN.md)** | Planned | 001 | 2026-12-28 |
| [002-01 Native image build](002-deployment/01-native-image.md) | Planned | 001-03 | 2026-12-28 |
| [002-02 Server stack and tunnel](002-deployment/02-server-stack.md) | Planned | 002-01 | 2026-12-28 |
| [002-03 Production sign-in and frontend](002-deployment/03-frontend-and-clerk.md) | Planned | 001-04, 002-02 | 2026-12-28 |
| [002-04 Backups](002-deployment/04-backups.md) | Planned | 002-02 | 2026-12-28 |
| [005-03 Import from the spreadsheet](005-history/03-import.md) | Planned | 002-04, 005-01 | 2026-12-28 |

The table is in the order of work: 001, 003, 004, 005, 006, 007, and deployment (002) last, as the owner decided on
2026-12-28. Until then the app runs only on a developer's computer, so real data stays in the spreadsheet. The
import (005-03) needs the production server and its backups, so it comes after 002.
