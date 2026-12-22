// Shared Prettier config: the style of every project. Consumers extend it and override what they need:
//   import base from '@antoine-mady/dev-toolkit/presets/prettier.mjs'
//   export default { ...base, printWidth: 120 }
export default {
  semi: false,
  singleQuote: true,
  quoteProps: 'consistent',
  trailingComma: 'es5',
  printWidth: 100,
  tabWidth: 2,
  useTabs: false,
  arrowParens: 'always',
  endOfLine: 'lf',
}
