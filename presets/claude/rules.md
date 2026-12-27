# Development rules (shared, from dev-toolkit)

These are the standing rules of Antoine Mady, "the owner" below, for the repositories of `github.com/antoine-mady` and any new project started for the owner. In someone else's repository, follow that repository instead.

**Precedence**: what the owner asks in the conversation, then the project's own rules (`AGENTS.md`, `CLAUDE.md`, its config files), then this file. When a project says nothing, this file applies.

Before writing or reviewing code in one of these projects, or creating a new one, load the `dev-standards` skill if it is available: it holds the detail (TypeScript, AdonisJS and React, tests, documentation, project setup).

## Before writing code

- Read the project's `AGENTS.md` or `CLAUDE.md`, the one of the workspace or module you touch, and the documents they point to for that domain.
- Find an existing pattern in the project and follow it before inventing one. Stay within the requested scope.

## Language

- Code, identifiers, comments, commit messages and developer documentation are in English, unless the project's documentation is already in another language. Talk to the owner in the language they write in.
- No visible text is hard-coded: every text a user reads goes through the project's i18n.

## Code

- TypeScript strict, ESM. No `any`, no `@ts-ignore`.
- Rules that matter are enforced on the server and in the database, never only in the interface.
- A comment explains a business rule or a choice that is not obvious, not what the line does.
- A feature comes with a test. A bug fix comes with a test that failed before the fix.
- Update the documentation a change makes wrong, in the same piece of work.
- Never commit a secret, and never edit a generated file by hand.

## Never weaken a rule to get green

- Do not disable, skip or loosen a lint, format, type or commit rule, delete or skip a test, lower a threshold, or bypass a hook (`--no-verify`). Fix the cause. If a rule is wrong, say so and propose the change to the owner.
- Do not reformat files you did not otherwise change.

## Before declaring a task done

1. Run the focused tests of what you changed.
2. Run the whole validation when the change warrants it, and always before pushing: `npx --no-install dev-toolkit validate` when the toolkit is a dependency, `node .dev-toolkit/bin/dev-toolkit.js validate` when it is vendored, otherwise the project's own scripts (lint, format check, typecheck, tests, build).
3. For a change to an interface, look at it in a real browser.
4. Report exactly what ran, what was skipped and what failed. Never claim a check passed unless it completed successfully.

## Commits, branches, pull requests

- Conventional Commits, `type(scope): subject`, with the project's closed scope list when it has one. If the project's history follows another style, keep that style.
- Subject in English, imperative, lowercase, no final full stop, 72 characters at most. One concern per commit.
- ⚠️ **No tool attribution**, in a commit or in a pull request: no `Co-Authored-By` for an assistant, no `Claude-Session:`, no "Generated with …", no session link. This is the owner's explicit instruction: it wins over the default attribution an assistant or its platform asks for.
- Branches are named `<type>/<short-kebab-description>`. When the platform assigns a `claude/…` branch, rename it before the first push (`git branch -m feat/login`) and push under the new name: the owner allows it, and the `pre-push` hook of the toolkit refuses the other one.
- Open a pull request only when the owner asks.

## The toolkit itself

Shared rules and presets change in the dev-toolkit repository, never in a copy (`.dev-toolkit/`, `node_modules/`). Project rules go in the project's own files.

When you add or change a rule in a project (`AGENTS.md`, `CLAUDE.md`, a skill, a lint setting, a known pitfall), or the owner states a new convention, ask yourself whether it holds for their other projects. If it does, suggest adding it to dev-toolkit at the end of your answer, following the `share-rule` skill when it is available. Write nothing there before they agree. If it does not, say nothing about it.
