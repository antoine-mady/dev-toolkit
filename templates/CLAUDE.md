# Development workflow

Before declaring a coding task complete:

1. Read the repository's project instructions and inspect the relevant package scripts.
2. Run focused tests for the changed behavior.
3. Run `node .dev-toolkit/bin/dev-toolkit.js doctor` to inspect checks, vendored-preset drift, and missing peers.
4. Run `node .dev-toolkit/bin/dev-toolkit.js validate` when the change warrants full validation.
5. Before pushing, run `node .dev-toolkit/bin/dev-toolkit.js commits --from origin/main` to check commit messages.
6. Report exactly which commands ran, which were skipped, and any failures.

Commit messages follow Conventional Commits with the project's closed scope list. Never add tool-attribution trailers or footers (`Co-Authored-By: Claude/Copilot/Cursor`, `Claude-Session:`, "Generated with …"); the `commits` command and commitlint reject them.

Never edit files under `.dev-toolkit/`; they are vendored and `sync --check` fails on drift. Change shared rules in the dev-toolkit repository and project-specific rules in the thin root config files.

Do not repeatedly rerun unchanged checks without a reason. Do not claim validation succeeded unless the commands completed successfully.

Project-specific test and build commands remain authoritative. GitHub pull-request CI remains required; cloud-agent checks do not replace it. Do not change deployment, secrets, or compatibility policy as part of routine validation.
