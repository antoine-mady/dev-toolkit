# Inertia and React

## A page

1. The controller: `inertia.render('reports/index', { reports })`. The name is the path under `inertia/pages/`.
2. Everything in the props can be read in the page source, shown or not. Send what is displayed, nothing more.
3. The page's type comes from what the project already uses: generated types (`@generated/data`), or its own `InertiaPages`. Declare props with `type`, not `interface`: an interface is not accepted as serialisable data.
4. Its texts, in every language; its loading, empty and error states; a functional test on its props.

Props that cost something:

| Helper | When it is computed |
| --- | --- |
| `inertia.defer(() => …)` | After the first render, in a second request. Show a fallback with `<Deferred>`. |
| `inertia.optional(() => …)` | Only when a partial reload asks for it (`router.reload({ only: ['menu'] })`). |
| `inertia.always(value)` | Also in a partial reload that did not ask for it. |
| `inertia.merge(value)` | Added to what the page already has ("load more"). |

A prop given as a plain value is computed on every partial reload, even when it is not asked for: wrap a slow one in a function. The same holds for `share()` in the Inertia middleware, which runs for every page: keep it small.

## Forms and navigation

- `useForm` for a form: `form.post(url)`, `form.errors.<field>`, `form.processing`. Use the project's field component, which ties the label, the control and the error.
- After a POST the server redirects; it does not render. The page then reloads its own props: do not copy props in a state that would hide the new ones.
- A link is `<Link>`; a navigation in code is `router.visit`. With `@adonisjs/inertia` 5, `Link` and `Form` from `@adonisjs/inertia/react` take a route name, checked by TypeScript.
- A `fetch` to the application itself loses the redirects, the errors and the CSRF token Inertia handles. Keep it for what is not a page visit.
- `localStorage`, `window` or a date formatted in the local time zone differ between server and browser: with SSR, read them in an effect.

## Inertia 2 and Inertia 3

Look at `@inertiajs/react` in `package.json` first.

| Inertia 2 | Inertia 3 |
| --- | --- |
| Axios included | Removed: built-in client. Interceptors written for axios no longer run. |
| Events `invalid`, `exception` | `httpException`, `networkError` |
| `router.cancel()` | `router.cancelAll()` |
| `Page.layout = (page) => <Layout>{page}</Layout>` | Still works. A layout component that is an arrow function goes in an array: `Page.layout = [Layout]`. |
| `<title inertia>` | `<title data-inertia>` |
| React 18 | React 19 |

## React

- `react-best-practices` and `composition-patterns` (this plugin) cover performance and component design. They are written for Next.js too: skip what concerns Server Components, Server Actions, `next/*`, SWR and route handlers. Here the server gives the data as props.
- A value computed from props or state is computed during render, not stored by an effect.
- An effect that subscribes (socket, channel, timer) returns its cleanup, and reads changing values through a ref instead of subscribing again at each render.
