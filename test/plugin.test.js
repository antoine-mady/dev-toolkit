import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const plugin = join(repo, 'presets/claude');
const webStack = join(repo, 'plugins/web-stack');
const json = async (path) => JSON.parse(await readFile(path, 'utf8'));

// Claude Code cuts the output of a SessionStart hook at 10,000 characters.
const HOOK_OUTPUT_LIMIT = 10_000;
// Claude Code cuts the description of a skill at 1,536 characters.
const DESCRIPTION_LIMIT = 1_536;

test('the marketplace lists both plugins, at the version of the package', async () => {
  const { plugins } = await json(join(repo, '.claude-plugin/marketplace.json'));
  const { version } = await json(join(repo, 'package.json'));
  assert.deepEqual(plugins.map(({ source }) => resolve(repo, source)), [plugin, webStack]);
  for (const { name, source } of plugins) {
    const manifest = await json(join(repo, source, '.claude-plugin/plugin.json'));
    assert.equal(manifest.name, name);
    assert.equal(manifest.version, version, name);
  }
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

test('each skill of ours is named after its folder and its links resolve', async () => {
  const ours = (await readdir(join(plugin, 'skills'))).map((name) => join(plugin, 'skills', name));
  for (const dir of [...ours, join(webStack, 'skills/adonisjs'), join(webStack, 'skills/pandacss')]) {
    const name = basename(dir);
    const text = await readFile(join(dir, 'SKILL.md'), 'utf8');
    assert.equal(text.match(/^name: (.+)$/m)?.[1], name);
    const description = text.match(/^description: (.+)$/m)?.[1] ?? '';
    assert.ok(description.length > 0 && description.length < DESCRIPTION_LIMIT, name);
    for (const [, target] of text.matchAll(/\]\(([^)#]+)\)/g)) {
      assert.ok(existsSync(join(dir, target)), `${name}: ${target}`);
    }
  }
});
