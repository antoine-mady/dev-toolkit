#!/bin/sh
# SessionStart hook, cloud sessions only: the right Node, and the dependencies.
#
# A cloud session starts on a fresh clone. Without node_modules there is no husky, so nothing checks the agent's
# commits and pushes; and the default Node is not the one the projects require. The hook of a repository cannot do
# this: Claude Code does not run them in a session opened on several repositories. A plugin's hook always runs.
#
# What this prints is added to Claude's context: npm's own output goes to stderr. It never fails the session.
[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0

OWNER='github\.com[:/]antoine-mady/'
NODE_ROOT=${DEV_TOOLKIT_NODE_ROOT:-/opt} # where the cloud image keeps its other versions, as node<major>

# Installing runs the scripts of the repository: only for the owner's.
is_owned() { [ -f "$1/package.json" ] && git -C "$1" remote get-url origin 2>/dev/null | grep -qi "$OWNER"; }

repos=''
if is_owned .; then repos=.; else
  for dir in */; do
    dir=${dir%/}
    case $dir in *[!A-Za-z0-9._-]*) continue ;; esac
    if is_owned "$dir"; then repos="$repos $dir"; fi
  done
fi
[ -n "$repos" ] || exit 0

# The highest major the repositories ask for in .nvmrc.
wanted=0
for repo in $repos; do
  major=$(sed -n 's/^v\{0,1\}\([0-9][0-9]*\).*/\1/p' "$repo/.nvmrc" 2>/dev/null | head -n 1)
  if [ "${major:-0}" -gt "$wanted" ]; then wanted=$major; fi
done
current=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$wanted" -gt "$current" ] && [ -x "$NODE_ROOT/node$wanted/bin/node" ]; then
  previous=$(command -v node)
  PATH="$NODE_ROOT/node$wanted/bin:$PATH"
  export PATH
  if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
    echo "export PATH=\"$NODE_ROOT/node$wanted/bin:\$PATH\"" >>"$CLAUDE_ENV_FILE"
    echo "Node $wanted is now first on the PATH, as .nvmrc asks. The Playwright preinstalled in the container only loads with the previous one: run its scripts with $previous."
  else
    echo "The projects need Node $wanted: prefix commands with PATH=$NODE_ROOT/node$wanted/bin:\$PATH."
  fi
fi

missing=''
for repo in $repos; do
  # Without a lock file there is nothing `npm ci` can install, and often nothing to install at all.
  if [ -f "$repo/package-lock.json" ] && [ ! -d "$repo/node_modules" ]; then missing="$missing $repo"; fi
done
[ -n "$missing" ] || exit 0

if [ "$repos" = . ]; then
  # A repository with its own SessionStart hook installs by itself, at the same time as this one.
  if grep -q SessionStart .claude/settings.json 2>/dev/null; then exit 0; fi
  if npm ci --no-audit --no-fund >&2; then
    echo 'The dependencies were installed with `npm ci`: the git hooks are active.'
  else
    echo 'The dependencies are NOT installed, so no git hook checks a commit or a push. Install them before committing.'
  fi
else
  echo "Dependencies not installed in:$missing. Without them no git hook checks a commit or a push: run \`npm ci\` in a repository before changing it."
fi
exit 0
