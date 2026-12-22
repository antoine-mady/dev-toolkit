import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const plugin = join(repo, 'presets/claude');
const json = async (path) => JSON.parse(await readFile(path, 'utf8'));

// Claude Code cuts the output of a SessionStart hook at 10,000 characters.
const HOOK_OUTPUT_LIMIT = 10_000;
// Claude Code cuts the description of a skill at 1,536 characters.
const DESCRIPTION_LIMIT = 1_536;

test('the marketplace entry points to the plugin, at the version of the package', async () => {
  const [marketplace, manifest, pkg] = await Promise.all([
    json(join(repo, '.claude-plugin/marketplace.json')),
    json(join(plugin, '.claude-plugin/plugin.json')),
    json(join(repo, 'package.json')),
  ]);
  const [entry] = marketplace.plugins;
  assert.equal(resolve(repo, entry.source), plugin);
  assert.equal(entry.name, manifest.name);
  assert.equal(manifest.version, pkg.version);
});

test('the session hook prints the core rules, whole', { skip: process.platform === 'win32' }, async () => {
  const { hooks } = await json(join(plugin, 'hooks/hooks.json'));
  const { command } = hooks.SessionStart[0].hooks[0];
  const run = spawnSync('sh', ['-c', command], {
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PLUGIN_ROOT: plugin },
  });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout, await readFile(join(plugin, 'rules.md'), 'utf8'));
  assert.ok(run.stdout.length < HOOK_OUTPUT_LIMIT, `${run.stdout.length} characters`);
});

test('each skill is named after its folder and its links resolve', async () => {
  for (const name of await readdir(join(plugin, 'skills'))) {
    const dir = join(plugin, 'skills', name);
    const text = await readFile(join(dir, 'SKILL.md'), 'utf8');
    assert.equal(text.match(/^name: (.+)$/m)?.[1], name);
    const description = text.match(/^description: (.+)$/m)?.[1] ?? '';
    assert.ok(description.length > 0 && description.length < DESCRIPTION_LIMIT, name);
    for (const [, target] of text.matchAll(/\]\(([^)#]+)\)/g)) {
      assert.ok(existsSync(join(dir, target)), `${name}: ${target}`);
    }
  }
});
