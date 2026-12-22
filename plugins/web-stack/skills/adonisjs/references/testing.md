# Tests

- A rule that needs no framework lives in a pure function, tested alone. Japa functional tests check the requests; Playwright checks what only a browser shows.
- Run one file while working: `node ace test functional --files=tests/functional/reports.spec.ts`.
- `NODE_ENV=test` and `.env.test` give the tests their own database. Check it before running anything that empties one.

```ts
test.group('reports', (group) => {
  group.each.setup(() => testUtils.db().wrapInGlobalTransaction())

  test('refuses a report without a title', async ({ client, assert }) => {
    const response = await client.post('/reports').loginAs(user).withCsrfToken().accept('json').json({ title: '' })
    response.assertStatus(422)
    assert.lengthOf(await Report.all(), 0)
  })
})
```

- `.redirects(0)` to check a redirect rather than the page it leads to. A validation error is a 422 only with `.accept('json')`; sending `.json(…)` is not enough. Without it, it is a redirect, which the client follows to a 200.
- **Props of a page**: with the `inertiaApiClient(app)` plugin in `tests/bootstrap.ts`, `.withInertia()` then `response.assertInertiaPropsContains({ … })`. Without it, the request needs both headers, `x-inertia: true` and `x-inertia-version`: with the first alone, the answer is a 409.
- A deferred or optional prop is absent from the first answer: ask for it with `.withInertiaPartialReload('reports/index', ['stats'])`.
- For each action, test the refusals too: signed out, without the permission, and the record of someone else (404).
- Time is given to the code (a clock, a parameter), never read by the test: a test built on "in three days" or on a month's name fails on some dates of the year (year end, February, clock changes, accents of `août` and `décembre` against `\w`).
- An external service is replaced by a fake of the project. No test reaches the network.

## What these tests do not show

`withCsrfToken()` gives a token even when the page has none, and Japa does not render React. A broken cookie, an unstyled page or an error flashed in the wrong bag pass every functional test. After a change to sessions, CSRF, styles or a form, open the page in a browser.
