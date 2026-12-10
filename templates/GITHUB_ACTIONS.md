# GitHub Actions integration

For a private toolkit, check out the source alongside the application instead of adding a Git dependency to the application's package manifest. This avoids changing its lockfile just to obtain the CLI.

```yaml
- uses: actions/checkout@v5
- uses: actions/checkout@v5
  with:
    repository: antoine-mady/dev-toolkit
    ref: <tested-commit-sha>
    path: .dev-toolkit
    token: ${{ secrets.DEV_TOOLKIT_READ_TOKEN }}
- uses: actions/setup-node@v5
  with:
    node-version: 24
    cache: npm
- run: npm ci
- run: node .dev-toolkit/bin/dev-toolkit.js validate
```

Create a fine-grained GitHub token with read-only `Contents` access to `antoine-mady/dev-toolkit`. Store it as `DEV_TOOLKIT_READ_TOKEN` in each consuming repository (or an organization secret). Never print or commit it. The consumer repository's default `GITHUB_TOKEN` does not automatically grant access to this separate private repository.

Pin `ref` to a tested commit SHA (or a protected release tag); do not use the moving `main` branch in CI.

The CLI reads `dev-toolkit.config.json` and the scripts from the current application directory. Keep dependency installation, environment setup, database migrations, compatibility matrices, and deployment in the application workflow.

Keep a required PR workflow in every application repository. Cloud-agent validation does not replace CI, branch protection, secrets, or deployment gates.
