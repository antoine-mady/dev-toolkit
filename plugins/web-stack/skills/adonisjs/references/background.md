# Live updates and background work

## Transmit (server-sent events)

- ⚠️ A channel without a `transmit.authorize` rule is open to anyone who knows its name. Declare one for each channel in `start/transmit.ts`:

```ts
transmit.authorize<{ id: string }>('rooms/:id', async ({ auth }, { id }) => isMember(auth.user, id))
```

- Broadcast that something changed (`{ rev: 12 }`), not the data. The page reloads its own props, which the server computes for that user: `router.reload({ only: ['room'] })`.
- Broadcast after the commit.
- A message sent before the subscription is not replayed, and a proxy can cut the stream. Reload once when the subscription is in place, and keep a slow poll as a net.
- One listener per channel and per page. Unsubscribing and subscribing again in the same render sends two requests that can arrive in the wrong order.
- The reverse proxy must not buffer nor compress `text/event-stream`.

## Jobs

- What is slow or calls a third party (e-mail, SMS, webhook, image) is a job, dispatched after the write is committed.
- A job can run twice: make it idempotent (a state read again from the database, a unique key). It carries ids, not models.
- Retries have a limit and a growing delay. What is still failing afterwards is logged with enough to find it.
- With the `sync` driver, in tests, the job runs inside the request: order and transactions differ from production.
- `@adonisjs/queue` is still in 0.x: read its installed types before using an option. Its worker is a separate process (`node ace queue:work`), to start in development and to deploy.

## Scheduled tasks

- A task finds what is due by reading the database ("reminders not sent, for tomorrow"), not by assuming it ran at the right time: it can be late, or run twice.
- Name the time zone of a schedule that means something to people ("every day at 8").
- A timer or an open connection started at boot keeps every `node ace` command from ending. Start it in the `web` environment only.
