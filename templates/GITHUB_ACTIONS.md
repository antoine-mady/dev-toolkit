# GitHub Actions integration guidance

Use the same project-owned scripts locally and in CI. Install dependencies once per job with the lockfile (`npm ci`), then run `npx dev-toolkit validate`.

Keep required pull-request checks in GitHub Actions. Restrict expensive compatibility matrices to pull requests or scheduled/manual runs where appropriate. Do not move deployment credentials or production deployment steps into this toolkit.
