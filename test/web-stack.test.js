import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashFolder } from '../scripts/lib/hash-folder.mjs';

const plugin = resolve(dirname(fileURLToPath(import.meta.url)), '../plugins/web-stack');
const sources = JSON.parse(await readFile(join(plugin, 'sources.json'), 'utf8'));

test('a third-party skill is the copy that was reviewed, at a full commit, with its licence', { skip: process.platform === 'win32' }, async () => {
  for (const { skill, commit, license, sha256 } of sources) {
    assert.match(commit, /^[0-9a-f]{40}$/, skill);
    assert.ok(license, skill);
    assert.equal(hashFolder(join(plugin, 'skills', skill)), sha256, `${skill} was edited: run scripts/import-skills.mjs`);
  }
});

test('the third-party skills hold text only: nothing Claude would execute', async () => {
  for (const { skill } of sources) {
    for (const file of await readdir(join(plugin, 'skills', skill), { recursive: true, withFileTypes: true })) {
      assert.ok(file.isDirectory() || (file.isFile() && /(\.(md|txt|json)|^LICENSE)$/.test(file.name)), `${skill}: ${file.name}`);
    }
  }
});

test('the design skill only sends to skills that are here', async () => {
  const skills = await readdir(join(plugin, 'skills'));
  const table = (await readFile(join(plugin, 'skills/design/SKILL.md'), 'utf8')).split('\n').filter((line) => line.startsWith('| ')).slice(2);
  const named = table.flatMap((line) => [...line.matchAll(/`([a-z-]+)`/g)].map(([, name]) => name));
  assert.ok(named.length > 8);
  for (const name of named) assert.ok(skills.includes(name), name);
});

test('every third-party skill is listed in NOTICE.md', async () => {
  const notice = await readFile(join(plugin, 'NOTICE.md'), 'utf8');
  const own = new Set(['adonisjs', 'design', 'pandacss']);
  for (const name of await readdir(join(plugin, 'skills'))) {
    assert.equal(sources.some(({ skill }) => skill === name), !own.has(name), name);
    if (!own.has(name)) assert.ok(notice.includes(`\`${name}\``), name);
  }
  assert.ok(existsSync(join(plugin, 'skills/frontend-design/LICENSE.txt')));
});
