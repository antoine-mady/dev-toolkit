// Shared lint-staged config. Peers: lint-staged (plus eslint/prettier when used).
//   import { createLintStagedConfig } from './.dev-toolkit/presets/lint-staged.mjs';
//   export default createLintStagedConfig();
export function createLintStagedConfig({ eslint = true, prettier = true, extra = {} } = {}) {
  return {
    [`*.{ts,tsx,js,jsx,mjs,cjs}`]: [eslint && 'eslint --fix --no-warn-ignored', prettier && 'prettier --write'].filter(Boolean),
    '*.{json,md,yml,yaml,css}': prettier ? ['prettier --write'] : [],
    ...extra,
  };
}

export default createLintStagedConfig;
