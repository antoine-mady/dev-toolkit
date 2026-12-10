import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const cli = new URL('../bin/dev-toolkit.js', import.meta.url);

async function fixture({ scripts = {}, config } = {}) {
  const cwd = await mkdtemp(join(tmpdir(), 'dev-toolkit-'));
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ private: true, scripts }));
  if (config !== undefined) await writeFile(join(cwd, 'dev-toolkit.config.json'), JSON.stringify(config));
  return {
    cwd,
    run(...args) {
      return spawnSync(process.execPath, [cli.pathname, ...args], { cwd, encoding: 'utf8' });
    },
    cleanup() { return rm(cwd, { recursive: true, force: true }); },
  };
}

test('package exposes the CLI binary', async () => {
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.bin['dev-toolkit'], './bin/dev-toolkit.js');
});

test('doctor reports scripts that exist and scripts that are missing', async (t) => {
  const f = await fixture({ scripts: { lint: 'echo lint' }, config: { checks: ['lint', 'test'] } });
  t.after(() => f.cleanup());
  const result = f.run('doctor');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /✓ lint/);
  assert.match(result.stdout, /– test \(not defined\)/);
});

test('validate runs available scripts and skips missing ones by default', async (t) => {
  const f = await fixture({
    scripts: { lint: "node -e \"require('node:fs').writeFileSync('lint.ok', 'yes')\"" },
    config: { checks: ['lint', 'test'] },
  });
  t.after(() => f.cleanup());
  const result = f.run('validate');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(await readFile(join(f.cwd, 'lint.ok'), 'utf8'), 'yes');
  assert.match(result.stdout, /Skipping test/);
  assert.match(result.stdout, /Validation complete/);
});

test('dry-run lists commands without executing them', async (t) => {
  const f = await fixture({
    scripts: { lint: "node -e \"require('node:fs').writeFileSync('should-not-exist', '')\"" },
    config: { checks: ['lint'] },
  });
  t.after(() => f.cleanup());
  const result = f.run('validate', '--dry-run');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Would run: npm run lint/);
  await assert.rejects(readFile(join(f.cwd, 'should-not-exist')));
});

test('validate fails before running when required scripts are missing', async (t) => {
  const f = await fixture({ scripts: {}, config: { checks: ['lint'], skipMissing: false } });
  t.after(() => f.cleanup());
  const result = f.run('validate');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing project scripts: lint/);
});

test('validate stops on the first failing script', async (t) => {
  const f = await fixture({
    scripts: {
      lint: 'node -e "process.exit(7)"',
      test: "node -e \"require('node:fs').writeFileSync('test-ran', '')\"",
    },
    config: { checks: ['lint', 'test'] },
  });
  t.after(() => f.cleanup());
  const result = f.run('validate');
  assert.equal(result.status, 7);
  assert.match(result.stderr, /lint failed/);
  await assert.rejects(readFile(join(f.cwd, 'test-ran')));
});

test('invalid configuration is reported instead of silently ignored', async (t) => {
  const f = await fixture({ scripts: { lint: 'echo lint' } });
  t.after(() => f.cleanup());
  await writeFile(join(f.cwd, 'dev-toolkit.config.json'), '{broken');
  const result = f.run('validate');
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Invalid JSON/);
});
