# Development workflow

Before declaring a coding task complete:

1. Inspect the repository scripts and relevant project instructions.
2. Run focused tests for the changed behavior.
3. Run `npx dev-toolkit validate` when the change warrants full validation.
4. Report exactly which checks ran and any checks skipped or failing.
5. Do not repeatedly rerun unchanged checks without a reason.

Do not claim validation succeeded unless the commands completed successfully. Project-specific test and build commands remain authoritative. GitHub pull-request CI remains required; local/cloud checks do not replace it.
