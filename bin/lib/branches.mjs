// Branch names: `<type>/<short-kebab-description>`.

/** The types of Conventional Commits: a branch is named like the commits it carries. */
export const BRANCH_TYPES = ['feat', 'fix', 'docs', 'refactor', 'perf', 'test', 'build', 'ci', 'chore', 'style', 'revert'];
/** The long-lived branches, and those of bots, which cannot be renamed. The name a cloud session is given can be. */
export const ALLOWED_BRANCHES = ['main', 'master', 'dev', 'develop', 'dependabot/*', 'renovate/*'];

const DESCRIPTION = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const DELETED = /^0+$/;

const isAllowed = (name, pattern) => (pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : name === pattern);

/** Null when the name is right, otherwise what to tell the author. */
export function branchProblem(name, { types = BRANCH_TYPES, allow = ALLOWED_BRANCHES } = {}) {
  if (allow.some((pattern) => isAllowed(name, pattern))) return null;
  const slash = name.indexOf('/');
  if (types.includes(name.slice(0, slash)) && DESCRIPTION.test(name.slice(slash + 1))) return null;
  return [
    `✗ branch "${name}" is not named <type>/<short-kebab-description>, for example fix/login-error`,
    `  types: ${types.join(', ')}`,
    '  rename it: git branch -m <type>/<short-kebab-description>',
  ].join('\n');
}

/**
 * The branches a push creates or updates, from what git gives a pre-push hook on its standard input. It is the name on
 * the remote that counts (`git push origin HEAD:fix/x`). A deletion passes: a badly named branch must stay removable.
 */
export function pushedBranches(input) {
  return input.split('\n').map((line) => line.trim().split(/\s+/)).flatMap(([, localSha, remoteRef]) =>
    remoteRef?.startsWith('refs/heads/') && !DELETED.test(localSha) ? [remoteRef.slice('refs/heads/'.length)] : []);
}
