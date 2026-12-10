// Shared Prettier config. Consumers extend it and override what they need:
//   import base from './.dev-toolkit/presets/prettier.mjs';
//   export default { ...base, printWidth: 120 };
export default {
  semi: true,
  singleQuote: true,
  trailingComma: 'all',
  printWidth: 100,
  tabWidth: 2,
  useTabs: false,
  arrowParens: 'always',
  endOfLine: 'lf',
};
