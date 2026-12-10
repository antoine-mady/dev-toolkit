---
name: validate
description: Run the shared code-quality checks (dev-toolkit validate, sync --check, commits) and report exactly what passed, failed or was skipped. Use before declaring a task done or before pushing.
---

Run these from the repository root, in order, and stop at the first failure:

1. `node .dev-toolkit/bin/dev-toolkit.js sync --check`
2. `node .dev-toolkit/bin/dev-toolkit.js validate`
3. `node .dev-toolkit/bin/dev-toolkit.js commits --from origin/main`

If a step fails, read its output, fix the cause (never weaken a rule, disable a check or skip a test), then rerun only from the failed step. Finish with a short report: each command, its result, and anything skipped with the reason. Do not claim success unless every command exited 0.
