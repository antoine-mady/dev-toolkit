// Shared lint-staged config. Peers: lint-staged (plus eslint/prettier when used).
//   import { createLintStagedConfig } from './.dev-toolkit/presets/lint-staged.mjs';
//   export default createLintStagedConfig({ code: '*.{ts,js}', data: '*.{json,yml}' });
export function createLintStagedConfig({
  eslint = true,
  prettier = true,
  code = '*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}',
  data = '*.{json,yml,yaml,css}', // Markdown is prose, wrapped by hand
  extra = {},
} = {}) {
  return {
    [code]: [eslint && 'eslint --fix --no-warn-ignored', prettier && 'prettier --write'].filter(Boolean),
    ...(prettier ? { [data]: ['prettier --write'] } : {}),
    ...extra,
  };
}

export default createLintStagedConfig;
