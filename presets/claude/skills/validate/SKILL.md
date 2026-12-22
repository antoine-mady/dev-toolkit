---
name: validate
description: Run the shared code-quality checks (dev-toolkit validate, commits) and report exactly what passed, failed or was skipped. Use before declaring a task done or before pushing.
---

Find how the toolkit is installed, from the repository root:

- `node_modules/@antoine-mady/dev-toolkit` exists: the command is `npx --no-install dev-toolkit`.
- `.dev-toolkit/bin/dev-toolkit.js` exists: the command is `node .dev-toolkit/bin/dev-toolkit.js`. If `.dev-toolkit/lock.json` exists too, run its `sync --check` first.
- `package.json` declares it but it is not installed: run `npm ci` first.
- Neither: run the project's own scripts, among `lint`, `format:check`, `typecheck`, `test` and `build`.

Then run in order, and stop at the first failure:

1. `<command> validate`
2. `<command> commits --from origin/<default branch>` (skip it when the vendored copy does not have this command)

If a step fails, read its output, fix the cause (never weaken a rule, disable a check or skip a test), then rerun from the failed step. Finish with a short report: each command, its result, and anything skipped with the reason. Do not claim success unless every command exited 0.
