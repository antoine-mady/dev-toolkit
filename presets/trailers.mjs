// Tool-attribution trailers that must never appear in commit messages.
// Shared by the commitlint preset and the `commits` CLI command.
export const FORBIDDEN_TRAILERS = [
  {
    name: 'co-authored-by tool',
    pattern:
      /^\s*co-authored-by:.*(claude|anthropic|copilot|cursor|chatgpt|openai|codex|gemini|aider)/im,
  },
  { name: 'Claude-Session trailer', pattern: /^\s*claude-session:/im },
  { name: '"Generated with" footer', pattern: /^.*generated with .*(claude|copilot|cursor)/im },
];

/** Returns the names of the forbidden trailers found in a commit message. */
export function findForbiddenTrailers(message) {
  return FORBIDDEN_TRAILERS.filter(({ pattern }) => pattern.test(message)).map(({ name }) => name);
}
