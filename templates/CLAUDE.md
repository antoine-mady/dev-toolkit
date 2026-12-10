# Development workflow

Before declaring a coding task complete:

1. Read the repository's project instructions and inspect the relevant package scripts.
2. Run focused tests for the changed behavior.
3. Run `npx dev-toolkit doctor` if you need to inspect the shared checks.
4. Run `npx dev-toolkit validate` when the change warrants full validation.
5. Report exactly which commands ran, which were skipped, and any failures.

Do not repeatedly rerun unchanged checks without a reason. Do not claim validation succeeded unless the commands completed successfully.

Project-specific test and build commands remain authoritative. GitHub pull-request CI remains required; cloud-agent checks do not replace it. Do not change deployment, secrets, or compatibility policy as part of routine validation.
