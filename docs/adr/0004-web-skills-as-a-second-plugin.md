# ADR 0004 — Web skills as a second plugin, with pinned copies

Status: accepted · Version introduced: 0.3.0

## Context

The standards say how the owner's code is written, not how the tools of the stack behave. The projects met the same
traps one after the other (a query outside its transaction, a style Panda cannot extract, an error in the wrong flash
bag). Popular skills cover React, PostgreSQL and interface design; none was found from the AdonisJS team.

## Decision

- A second plugin, `web-stack`, in the same marketplace and at the same version.
- `adonisjs` and `pandacss` are written here. What they state was checked against the installed packages, or comes from
  the official documentation.
- The others are unchanged copies, each pinned to a commit and hashed. Only skills made of text, with a licence that
  allows it, are taken.

## Alternatives rejected

- **In the `dev-toolkit` plugin**: the standards are wanted everywhere, the stack is not.
- **Links to the marketplaces of the authors**: a skill would change without being read, and cloud sessions only have
  what is saved on the account.
- **Installing them in each project** (`npx skills add`): one copy per project, each at its own version.

## Design skills (0.4.0)

Several popular design skills do more than write text. Two were left out, or taken in an older version:

- `taste-skill` 2.6 weighs 122 MB, with some 500 scripts and a hook at the end of each answer. Version 1.9, the last
  the author archived as text only, is the one copied.
- `impeccable` downloads and runs a program, and adds hooks to every edit. A project that wants it installs it itself.

They overlap and assume another stack, so `design`, written here, chooses between them and says what the project
decides.

## Consequences

- Updates are manual, and reviewed like code.
- The descriptions of the skills weigh on every session. A skill that is never used is removed.
- The skills for React also speak of Next.js; `adonisjs` says what to skip.
- A project that already has its own version of a skill keeps it: the names do not collide (`web-stack:pandacss`).
