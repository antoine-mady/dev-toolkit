---
name: dev-standards
description: Antoine Mady's development standards - how code, tests, documentation and commits are written in the antoine-mady projects (TypeScript, AdonisJS, Inertia, React, npm workspaces). Load it before writing, changing, refactoring or reviewing code in any antoine-mady repository, before creating a new project or package for the owner, and whenever the user mentions their conventions or norms, "mes conventions" or "mes normes de développement".
---

# Development standards

The short rules (language, commits, validation, no tool attribution) are in [rules.md](../../rules.md), loaded at session start by the plugin. Read that file now if its content is not already in your context. This skill adds the detail.

The project always wins: these standards fill the gaps a project leaves, they never justify rewriting code that follows the project's own convention. Where the project's code and its documentation disagree, say so rather than picking one silently.

## Read what the task needs

| Task | Read |
| --- | --- |
| Any TypeScript change, tests, dependencies | [references/code.md](references/code.md) |
| Server, database, pages, components, i18n, security | [references/web-app.md](references/web-app.md) |
| New project, new workspace, adding the toolkit to a project | [references/new-project.md](references/new-project.md) |

## How a change is carried out

1. **Understand**: the project's instructions, the domain's documentation, an existing example of the same thing.
2. **Decide**: for a choice that would be costly to reverse, state the options and the recommendation before building. Once taken, it gets a decision record (see below).
3. **Build** the smallest change that fully answers the request. Something else that deserves a fix is reported, not slipped into the change.
4. **Test** it, then **validate** the project.
5. **Document** what the change made wrong or incomplete.
6. **Commit**, one concern at a time, so that the history can be read and reverted.

## Documentation

- `README.md`: what it is, layout, commands, how to start. `AGENTS.md`: the rules an agent must follow (invariants, conventions, known pitfalls). `docs/adr/`: why the big choices were made. Each fact lives in one place and the others link to it.
- An ADR is numbered (`0007-short-title.md`) and holds the context, the decision, the alternatives rejected and the consequences. A reversed decision gets a new record; the old one is marked superseded.
- A trap that cost time goes under "Known pitfalls", with its cause and its fix.
- What needs no documentation: a typo, an internal rename, anything the code already says.

## Reviewing

Check in this order: correctness and the project's invariants, access control and data isolation, missing tests, then readability. Give `file:line` and a concrete failure for each finding. Do not report what the linter or the formatter already handles.
