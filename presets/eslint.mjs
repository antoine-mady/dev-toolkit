// Shared ESLint flat-config factory: ESM + strict TypeScript, no framework rules.
// Peers (installed by the consumer): eslint, @eslint/js, typescript-eslint, eslint-config-prettier.
//
//   import { createEslintConfig } from './.dev-toolkit/presets/eslint.mjs';
//   export default createEslintConfig({ ignores: ['dist'], overrides: [...] });
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

/**
 * @param {object} [options]
 * @param {string[]} [options.ignores]   Extra global ignore globs (merged with the defaults).
 * @param {boolean} [options.typeChecked] Use strict *type-checked* rules (needs a tsconfig).
 * @param {string}  [options.tsconfigRootDir] Required for typeChecked in monorepos.
 * @param {object}  [options.rules]      Extra rules applied to every file.
 * @param {object}  [options.globals]    Language globals (e.g. from the `globals` package).
 * @param {object[]} [options.overrides] Extra flat-config entries appended last (win over the preset).
 */
export function createEslintConfig(options = {}) {
  const { ignores = [], typeChecked = false, tsconfigRootDir, rules = {}, globals, overrides = [] } =
    options;
  const typescript = typeChecked ? tseslint.configs.strictTypeChecked : tseslint.configs.strict;
  return tseslint.config(
    { ignores: ['**/.dev-toolkit/**', '**/node_modules/**', '**/dist/**', '**/build/**', '**/coverage/**', ...ignores] },
    js.configs.recommended,
    ...typescript,
    {
      languageOptions: {
        sourceType: 'module',
        ecmaVersion: 'latest',
        ...(globals ? { globals } : {}),
        ...(typeChecked ? { parserOptions: { projectService: true, tsconfigRootDir } } : {}),
      },
      rules: {
        '@typescript-eslint/consistent-type-imports': 'error',
        '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
        ...rules,
      },
    },
    prettier,
    ...overrides,
  );
}

export default createEslintConfig;
