# GitHub Actions integration

Keep a required pull-request workflow in every consuming repository. Run the shared validator after checkout and dependency installation:

```yaml
- uses: actions/checkout@v5
- uses: actions/setup-node@v5
  with:
    node-version: 24
    cache: npm
- name: Authenticate to the private toolkit repository
  env:
    TOOLKIT_READ_TOKEN: ${{ secrets.TOOLKIT_READ_TOKEN }}
  run: |
    git config --global url."https://x-access-token:${TOOLKIT_READ_TOKEN}@github.com/".insteadOf "https://github.com/"
- run: npm ci
- run: npx --no-install dev-toolkit validate
```

The token must be read-only for `antoine-mady/dev-toolkit`, stored as a repository or organization secret, and never printed. The consuming repository's default `GITHUB_TOKEN` cannot read a different private repository unless access is explicitly granted.

The example assumes `dev-toolkit` is already pinned in the consumer's `package.json` and lockfile. Do not install from the moving `main` branch.

Keep app-specific steps where they belong:
- Add environment variables and database setup required by tests.
- Keep compatibility matrices for published packages.
- Keep deployment and release workflows separate.
- Keep PR CI as the merge gate, even when Claude Code runs validation in its cloud workspace.
