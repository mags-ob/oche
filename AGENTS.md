# Oche: start here

A self-hosted darts league app, built one feature at a time. This file only
points to things. It never holds plans, rules or status.

## Where things live

| Folder | What it holds |
| --- | --- |
| [stages/](CONTEXT.md) | How a feature moves from idea to working code, in order |
| `features/` | One folder per feature being worked on, with its status |
| [docs/plan/](docs/plan/README.md) | Shared reference: objectives, match model, system design, API |
| [ux/scorer-prototype/](ux/scorer-prototype/README.md) | The first clickable prototype |
| [app/](app/CONTEXT.md) | What people see |
| [server/](server/CONTEXT.md) | API, sign-in and database |
| [rules/](rules/CONTEXT.md) | How darts is scored, shared by both |
| `_templates/` | Blank starters; new work is a copy |
| `_tools/` | `links.py` checks that every link and input path resolves; `release.mjs` makes a release |

## Where to go

| If | Go to |
| --- | --- |
| Starting a feature | Copy `_templates/feature/` to `features/{name}/`, then [01_spec](stages/01_spec/CONTEXT.md) |
| Continuing a feature | Read `status:` in its `CONTEXT.md`, then open that stage |
| Asked for status | Run `grep -r "^status:" features` and report what it says |
| Choosing what's next | [Features by release](docs/plan/features.md) |
| Something isn't settled | [Open questions](docs/plan/open-questions.md); ask, don't assume |

## The one rule

A feature moves to the next stage only when a person has done that stage's
check and changed its `status:` line. An agent never changes that line.
