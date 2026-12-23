#!/usr/bin/env node
// Copies the third-party skills of plugins/web-stack/sources.json, unchanged, each at the commit written there, and
// records the hash of what was copied (test/web-stack.test.js compares it: a copy is never edited by hand).
//
//   node scripts/import-skills.mjs            # every skill
//   node scripts/import-skills.mjs <skill>…   # only these
//
// `exclude` leaves out top-level entries that are for another agent than Claude Code.
//
// To update one: change its `commit`, run this, and read the diff. A skill is a set of instructions Claude will follow:
// it is reviewed like code.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashFolder } from './lib/hash-folder.mjs';

const plugin = resolve(dirname(fileURLToPath(import.meta.url)), '../plugins/web-stack');
const file = join(plugin, 'sources.json');

function git(cwd, ...args) {
  const run = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_LFS_SKIP_SMUDGE: '1' } });
  if (run.status !== 0) throw new Error(`git ${args.join(' ')}: ${run.stderr.trim()}`);
}

function checkout({ repository, commit }) {
  const dir = mkdtempSync(join(tmpdir(), 'skills-'));
  git(dir, 'init', '-q');
  git(dir, 'fetch', '-q', '--depth', '1', repository, commit);
  git(dir, 'checkout', '-q', 'FETCH_HEAD');
  return dir;
}

function importSkills(names) {
  const sources = JSON.parse(readFileSync(file, 'utf8'));
  const unknown = names.filter((name) => !sources.some(({ skill }) => skill === name));
  if (unknown.length) throw new Error(`Not in sources.json: ${unknown.join(', ')}`);
  const checkouts = new Map();
  try {
    for (const source of sources.filter(({ skill }) => !names.length || names.includes(skill))) {
      const key = `${source.repository}@${source.commit}`;
      if (!checkouts.has(key)) checkouts.set(key, checkout(source));
      const from = checkouts.get(key);
      const target = join(plugin, 'skills', source.skill);
      for (const name of source.exclude ?? []) rmSync(join(from, source.path, name), { recursive: true });
      const entries = readdirSync(join(from, source.path), { recursive: true, withFileTypes: true });
      const unexpected = entries.find((entry) => !entry.isDirectory() && !entry.isFile());
      if (unexpected) throw new Error(`${source.skill}: ${unexpected.name} is not a plain file`);
      rmSync(target, { recursive: true, force: true });
      cpSync(join(from, source.path), target, { recursive: true });
      if (source.licenseFile && !existsSync(join(target, 'LICENSE'))) {
        cpSync(join(from, source.licenseFile), join(target, 'LICENSE'));
      }
      source.sha256 = hashFolder(target);
      console.log(`${source.skill}: ${source.commit.slice(0, 7)}`);
    }
  } finally {
    for (const dir of checkouts.values()) rmSync(dir, { recursive: true, force: true });
  }
  writeFileSync(file, `${JSON.stringify(sources, null, 2)}\n`);
}

importSkills(process.argv.slice(2));
