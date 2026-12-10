# GitHub Actions integration

Keep a tested copy of the CLI in each consuming repository at `.dev-toolkit/bin/dev-toolkit.js`. The source of truth remains this repository; sync the file when the shared runner changes.

No cross-repository checkout, GitHub token, or Actions secret is needed:

```yaml
- uses: actions/checkout@v5
- uses: actions/setup-node@v5
  with:
    node-version: 24
    cache: npm
- run: npm ci
- run: node .dev-toolkit/bin/dev-toolkit.js validate
```

The CLI reads `dev-toolkit.config.json` and the scripts from the current application directory. Keep dependency installation, environment setup, database migrations, compatibility matrices, and deployment in the application workflow.

Keep a required PR workflow in every application repository. Cloud-agent validation does not replace CI, branch protection, or deployment gates.
