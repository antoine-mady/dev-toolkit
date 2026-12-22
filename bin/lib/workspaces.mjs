// The npm workspaces of a repository, and the order their dependencies impose.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const posix = (path) => path.split(sep).join('/');

function expand(root, pattern) {
  if (!pattern.endsWith('/*')) return [join(root, pattern)];
  const parent = join(root, pattern.slice(0, -2));
  if (!existsSync(parent)) return [];
  return readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(parent, entry.name));
}

/** Workspaces of the root package.json, as `{ name, path, manifest }`. Patterns: `dir/*` and `dir/name`. */
export function findWorkspaces(root) {
  const { workspaces = [] } = readJson(join(root, 'package.json'));
  const patterns = (Array.isArray(workspaces) ? workspaces : (workspaces.packages ?? []))
    .map((pattern) => pattern.replace(/^\.\//, '').replace(/\/$/, ''));
  const unsupported = patterns.find((pattern) => /[*?{[!]/.test(pattern.replace(/\/\*$/, '')));
  if (unsupported) throw new Error(`Unsupported workspace pattern: ${unsupported} (use dir/* or dir/name)`);
  const dirs = new Set(patterns.flatMap((pattern) => expand(root, pattern)));
  return [...dirs].filter((dir) => existsSync(join(dir, 'package.json'))).map((dir) => {
    const manifest = readJson(join(dir, 'package.json'));
    const path = posix(relative(root, dir));
    if (!manifest.name) throw new Error(`${path}/package.json has no "name"`);
    return { name: manifest.name, path, manifest };
  });
}

/** Names of the workspaces each workspace declares, in any kind of dependency. */
export function dependencyMap(workspaces) {
  const names = new Set(workspaces.map(({ name }) => name));
  return new Map(workspaces.map(({ name, manifest }) => {
    const declared = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
      ...manifest.optionalDependencies,
      ...manifest.peerDependencies,
    };
    return [name, Object.keys(declared).filter((other) => other !== name && names.has(other))];
  }));
}

/** Dependencies first; ties broken by name, so that the order is stable. */
export function sortByDependencies(workspaces) {
  const needs = dependencyMap(workspaces);
  const waiting = [...workspaces].sort((a, b) => a.name.localeCompare(b.name));
  const ordered = [];
  const done = new Set();
  while (waiting.length) {
    const index = waiting.findIndex(({ name }) => needs.get(name).every((other) => done.has(other)));
    if (index === -1) {
      throw new Error(`Workspaces depend on each other in a cycle: ${waiting.map(({ name }) => name).join(', ')}`);
    }
    const [next] = waiting.splice(index, 1);
    done.add(next.name);
    ordered.push(next);
  }
  return ordered;
}
