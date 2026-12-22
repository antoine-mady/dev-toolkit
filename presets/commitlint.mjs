// Shared commitlint config factory. Peers: @commitlint/cli, @commitlint/config-conventional.
//
//   import { createCommitlintConfig } from './.dev-toolkit/presets/commitlint.mjs';
//   export default createCommitlintConfig({ scopes: ['repo', 'api', 'web'] });
import { findForbiddenTrailers } from './trailers.mjs';

/**
 * @param {object} [options]
 * @param {string[]} [options.scopes]  Closed scope list. Omit for free-form scopes.
 * @param {boolean} [options.scopeRequired] Reject commits without a scope (default false).
 * @param {string[]} [options.types]   Override the allowed types.
 * @param {object}   [options.rules]   Extra/overriding commitlint rules.
 */
export function createCommitlintConfig(options = {}) {
  const { scopes, scopeRequired = false, types, rules = {} } = options;
  return {
    extends: ['@commitlint/config-conventional'],
    plugins: [
      {
        rules: {
          'no-tool-attribution': (parsed) => {
            const found = findForbiddenTrailers(parsed.raw ?? '');
            return [
              found.length === 0,
              `commit message must not contain tool attribution (${found.join(', ')})`,
            ];
          },
        },
      },
    ],
    rules: {
      // Past 72 characters, `git log --oneline` and web interfaces cut the subject. The rest goes in the body.
      'header-max-length': [2, 'always', 72],
      ...(scopes ? { 'scope-enum': [2, 'always', scopes] } : {}),
      ...(scopeRequired ? { 'scope-empty': [2, 'never'] } : {}),
      ...(types ? { 'type-enum': [2, 'always', types] } : {}),
      'no-tool-attribution': [2, 'always'],
      ...rules,
    },
  };
}

export default createCommitlintConfig;
