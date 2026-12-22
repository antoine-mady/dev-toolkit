---
name: pandacss
description: Write and debug PandaCSS styles, tokens, recipes and configuration (v1 and v2). Use it when a project depends on `@pandacss/dev`, when writing `css()`, `cva()`, `sva()`, a recipe or a token, when upgrading from v1 to v2, and when a style has no effect, a variant is missing, an override loses or a page comes out unstyled.
---

# PandaCSS

Panda reads the source files and writes the CSS **before** the code runs. A style it cannot read there produces a class name with no CSS behind it, and no error. Nearly every "my style does nothing" is that.

First look at the version of `@pandacss/dev`, at `panda.config.ts`, and at how a neighbouring component does it. Documentation: `https://panda-css.com/llms.txt`.

## Order of preference

1. A component of the project's design system.
2. A recipe (`cva`, or `defineRecipe` in the config when it is shared), for what has variants.
3. `css()` next to the markup, for the rest.

Always with semantic tokens (`bg.surface`, `fg.muted`), never a raw colour. A missing value is added to the tokens. With `strictTokens`, a deliberate exception is written in brackets: `maxW: '[min(20rem, 90vw)]'`.

## Values known only at run time

| Written | CSS produced |
| --- | --- |
| `css({ width: size })`, `size` being a prop | none |
| `css({ color: ok ? 'green.600' : 'red.600' })` | both branches: fine |
| `badge({ tone: toneOf(x) })`, a **config** recipe | none for `tone`: add `staticCss: ['*']` to the recipe |
| the same with `cva` | every variant: fine |

A finite choice is a table of literals:

```ts
const TONES = { good: css({ color: 'green.600' }), bad: css({ color: 'red.600' }) }
```

A free value (a percentage, a position) goes through a CSS variable: `style={{ '--progress': `${value}%` }}` with `css({ width: 'var(--progress)' })` (TypeScript wants `as CSSProperties` on the style object).

## Overriding

- `cx` joins class names; it does not settle a conflict. `cx(css({ pt: '4' }), css({ pt: '6' }))` keeps both classes, and the order in the stylesheet decides, not the order written.
- Merge objects instead: `css({ pt: '4' }, { pt: '6' })` gives the last one. For styles received from a parent, take a style object (`css.raw`, `SystemStyleObject`) rather than a class name.
- Panda's CSS is in cascade layers: any rule outside a layer beats it, whatever its specificity. Keep only tokens and resets in hand-written global CSS, in a layer.

## Nothing is styled, or a style is missing

1. The file is in `include`. A workspace package whose components are used by the application must be there too.
2. The codegen has run since the config changed: `npx panda codegen`. `styled-system/` is generated: never edited, usually not committed.
3. The stylesheet has the `@layer reset, base, tokens, recipes, utilities;` line and is imported.
4. In v2, the presets are listed (below).
5. The value exists in its scale. A property without a scale passes the text as is: `gridTemplateColumns: '48 1fr'` is invalid CSS, dropped by the browser. Write `'12rem 1fr'`.
6. To see what was produced: `npx panda cssgen --outfile /tmp/panda.css`, then search it.

## From v1 to v2

- ⚠️ v2 has no default preset. Without them, tokens are left unresolved and `cssgen` reports no problem. Install both at the version of `@pandacss/dev` and list them:

```ts
import presetBase from '@pandacss/preset-base'
import presetPanda from '@pandacss/preset-panda'
export default defineConfig({ presets: [presetBase, presetPanda] /* … */ })
```

- Node 22 or newer, ESM only, every `@pandacss/*` package on the same major.
- `hooks` of the config move into `plugins`. `createStyleContext` becomes `createSlotRecipeContext` (`sva`) or `createRecipeContext` (`cva`). `matchTag` becomes `jsxMatchTag`.
- `panda inspect`, `validate` and `info` become `panda doctor`. The options `emitTokensOnly`, `clean`, `watch`, `gitignore`, `lightningcss` and the template-literal syntax are gone.
- Compare a few pages before and after, in a browser: a build that succeeds proves nothing about the styles.
