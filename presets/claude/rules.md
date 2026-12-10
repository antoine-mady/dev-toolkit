# Code-quality rules (shared, from dev-toolkit)

These rules come from the shared toolkit vendored in `.dev-toolkit/`. If a rule of this project (`AGENTS.md`, `CLAUDE.md`) contradicts one of them, the project's rule wins. Never edit anything under `.dev-toolkit/`: change shared rules in the dev-toolkit repository and project rules in the project's own files.

## Before declaring a task done

1. Run the focused tests of what you changed.
2. Run `node .dev-toolkit/bin/dev-toolkit.js validate` when the change warrants it (it runs lint, format, typecheck, test and build in order and stops at the first failure).
3. Before pushing, run `node .dev-toolkit/bin/dev-toolkit.js commits --from origin/main`.
4. Report exactly what ran, what was skipped and what failed. Never claim a check passed unless it completed successfully, and do not rerun unchanged checks without a reason.

## Never weaken a rule to get green

- Do not disable, skip or loosen a lint, format, type or commit rule, add `eslint-disable` or `@ts-ignore`, delete or skip a test, or lower a threshold to make a check pass. Fix the cause. If a rule is wrong, say so and propose the change to the owner.
- Do not reformat files you did not change. Do not reformat the whole repository.

## Commits

- Conventional Commits, `type(scope): subject`, with the project's closed scope list (see `commitlint.config.*`).
- Imperative, lowercase subject, no final full stop. One concern per commit.
- No tool-attribution trailer or footer: no `Co-Authored-By: Claude/Copilot/Cursor`, no `Claude-Session:`, no "Generated with …". Hooks and CI reject them.

## Drift and tooling

- `node .dev-toolkit/bin/dev-toolkit.js sync --check` must pass. If it fails, someone edited vendored files: restore them, do not commit the edit.
- `node .dev-toolkit/bin/dev-toolkit.js doctor` shows the configured checks, drift and missing peer packages.
- Updating the toolkit is a deliberate commit made with `sync` from a dev-toolkit checkout, not something to do in passing.

## Pull requests and GitHub

- Open a pull request only when the owner asks. Write its description without any attribution footer.
- Do not add tokens, secrets or credentials to the repository or to CI.
