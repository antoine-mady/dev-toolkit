# GitHub Actions integration

Each consumer vendors the CLI and shared presets into `.dev-toolkit/` with `dev-toolkit sync` (run from a toolkit checkout). The source of truth remains this repository. No cross-repository checkout, GitHub token, or Actions secret is needed.

```yaml
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
      - uses: actions/setup-node@v5
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: node .dev-toolkit/bin/dev-toolkit.js sync --check   # fails if vendored files drifted
      - run: node .dev-toolkit/bin/dev-toolkit.js validate

  commits:
    if: github.event_name == 'pull_request'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v5
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: >
          node .dev-toolkit/bin/dev-toolkit.js commits
          --from ${{ github.event.pull_request.base.sha }}
          --to ${{ github.event.pull_request.head.sha }}
```

`validate` reads `dev-toolkit.config.json` and the scripts from the current application directory. `commits` checks conventional-commit rules with the consumer's `commitlint.config.mjs` and rejects tool-attribution trailers. Keep dependency installation, environment setup, database migrations, compatibility matrices, and deployment in the application workflow.

[pr-hygiene.yml](pr-hygiene.yml) is a second workflow, to copy as it is: it checks the name of the branch and removes tool attribution from the description of the pull request.

Keep a required PR workflow in every application repository. Cloud-agent validation does not replace CI, branch protection, or deployment gates.
