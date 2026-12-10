// Shared ESLint flat-config factory: ESM + TypeScript, no framework rules.
// Peers (installed by the consumer): eslint (>=9.22), @eslint/js, typescript-eslint, eslint-config-prettier.
//
//   import { createEslintConfig } from './.dev-toolkit/presets/eslint.mjs';
//   export default createEslintConfig({ ignores: ['dist'], overrides: [...] });
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

const TYPESCRIPT_PRESETS = {
  recommended: () => tseslint.configs.recommended,
  strict: () => tseslint.configs.strict,
  'recommended-type-checked': () => tseslint.configs.recommendedTypeChecked,
  'strict-type-checked': () => tseslint.configs.strictTypeChecked,
};

/**
 * @param {object} [options]
 * @param {keyof typeof TYPESCRIPT_PRESETS} [options.typescript] typescript-eslint preset (default 'strict').
 *   A consumer migrating an existing codebase picks the preset it already passes, visibly, in its own file.
 * @param {string[]} [options.ignores]   Extra global ignore globs (merged with the defaults).
 * @param {string}  [options.tsconfigRootDir] Required for the *-type-checked presets in monorepos.
 * @param {object}  [options.rules]      Extra rules applied to every file (win over the preset).
 * @param {object}  [options.globals]    Language globals (e.g. `globals.node` from the `globals` package).
 * @param {object[]} [options.overrides] Extra flat-config entries appended last (win over the preset).
 */
export function createEslintConfig(options = {}) {
  const {
    typescript = 'strict',
    ignores = [],
    tsconfigRootDir,
    rules = {},
    globals,
    overrides = [],
  } = options;
  if (!(typescript in TYPESCRIPT_PRESETS)) {
    throw new Error(`Unknown typescript preset "${typescript}" (${Object.keys(TYPESCRIPT_PRESETS).join(', ')})`);
  }
  const typeChecked = typescript.endsWith('-type-checked');
  return defineConfig([
    globalIgnores([
      '**/.dev-toolkit/**',
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      ...ignores,
    ]),
    js.configs.recommended,
    TYPESCRIPT_PRESETS[typescript](),
    {
      languageOptions: {
        sourceType: 'module',
        ecmaVersion: 'latest',
        ...(globals ? { globals } : {}),
        ...(typeChecked ? { parserOptions: { projectService: true, tsconfigRootDir } } : {}),
      },
      rules: {
        '@typescript-eslint/consistent-type-imports': 'error',
        eqeqeq: ['error', 'always', { null: 'ignore' }],
        ...rules,
      },
    },
    prettier,
    ...overrides,
  ]);
}

export default createEslintConfig;
