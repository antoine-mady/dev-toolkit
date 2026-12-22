import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const cli = new URL('../bin/dev-toolkit.js', import.meta.url).pathname;
const log = (line) => `node -e "require('fs').appendFileSync(process.env.ORDER, '${line} ')"`;

/** `packages`: `{ 'packages/a': { name, deps, scripts } }`. `order()` is what the scripts wrote, in order. */
async function monorepo(t, packages, root = {}) {
  const cwd = await mkdtemp(join(tmpdir(), 'dev-toolkit-run-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ private: true, workspaces: ['apps/*', 'packages/*'], ...root }));
  for (const [path, { name, deps = [], scripts }] of Object.entries(packages)) {
    await mkdir(join(cwd, path), { recursive: true });
    const dependencies = Object.fromEntries(deps.map((dep) => [dep, '*']));
    await writeFile(join(cwd, path, 'package.json'), JSON.stringify({ name, version: '1.0.0', dependencies, scripts }));
  }
  const file = join(cwd, 'order.txt');
  return {
    cwd,
    run: (...args) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ORDER: file } }),
    order: async () => (await readFile(file, 'utf8').catch(() => '')).trim().split(' ').filter(Boolean),
  };
}

// In directory order the application comes first, and `a` before the `z` it needs.
const CHAIN = {
  'apps/web': { name: 'web', deps: ['a'], scripts: { build: log('web') } },
  'packages/a': { name: 'a', deps: ['z'], scripts: { build: log('a') } },
  'packages/z': { name: 'z', scripts: { build: log('z') } },
};

for (const flags of [[], ['--parallel']]) {
  test(`run ${flags.join('')} goes by dependency order`, async (t) => {
    const p = await monorepo(t, CHAIN);
    const r = p.run('run', 'build', ...flags);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(await p.order(), ['z', 'a', 'web']);
  });
}

test('run --parallel keeps the order through a workspace that has not the script', async (t) => {
  const p = await monorepo(t, { ...CHAIN, 'packages/a': { name: 'a', deps: ['z'], scripts: {} } });
  assert.equal(p.run('run', 'build', '--parallel').status, 0);
  assert.deepEqual(await p.order(), ['z', 'web']);
});

test('run filters by folder and by name, and refuses a filter that matches nothing', async (t) => {
  const p = await monorepo(t, CHAIN);
  assert.equal(p.run('run', 'build', 'packages', '--except', 'z').status, 0);
  assert.deepEqual(await p.order(), ['a']);
  for (const args of [['package'], ['--except', 'nope'], ['--bogus']]) {
    assert.equal(p.run('run', 'build', ...args).status, 2, args.join(' '));
  }
  assert.equal(p.run('run').status, 2);
});

test('run stops at the first failure; --parallel skips only what depends on it', async (t) => {
  const packages = {
    ...CHAIN,
    'packages/a': { name: 'a', deps: ['z'], scripts: { build: 'node -e "process.exit(4)"' } },
    'packages/other': { name: 'other', scripts: { build: log('other') } },
  };
  const inOrder = await monorepo(t, packages);
  const r = inOrder.run('run', 'build');
  assert.equal(r.status, 4);
  assert.match(r.stderr, /build failed: a$/m);
  assert.ok(!(await inOrder.order()).includes('web'));

  const together = await monorepo(t, packages);
  const parallel = together.run('run', 'build', '--parallel');
  assert.equal(parallel.status, 4);
  assert.match(parallel.stdout, /web: skipped/);
  assert.deepEqual((await together.order()).sort(), ['other', 'z']);
});

test('run reports a dependency cycle', async (t) => {
  const p = await monorepo(t, {
    'packages/a': { name: 'a', deps: ['b'], scripts: { build: log('a') } },
    'packages/b': { name: 'b', deps: ['a'], scripts: { build: log('b') } },
  });
  const r = p.run('run', 'build');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /cycle: a, b/);
});

test('validate runs a group together, reports every failure and stops before the next step', async (t) => {
  // Each script waits for the file of the other: run one after the other, they would both time out.
  const meet = (own, other, code) =>
    `node -e "const fs=require('fs');fs.writeFileSync('${own}','');const end=Date.now()+20000;` +
    `while(!fs.existsSync('${other}')){if(Date.now()>end)process.exit(99)};process.exit(${code})"`;
  const scripts = { lint: meet('l', 'y', 3), types: meet('y', 'l', 5), test: log('test') };
  const p = await monorepo(t, {}, { scripts });
  await writeFile(join(p.cwd, 'dev-toolkit.config.json'), JSON.stringify({ checks: [['lint', 'types'], 'test'] }));
  const r = p.run('validate');
  assert.equal(r.status, 3, r.stdout);
  assert.match(r.stderr, /lint failed \(exit code 3\)/);
  assert.match(r.stderr, /types failed \(exit code 5\)/);
  assert.deepEqual(await p.order(), []);
});

test('validate refuses an empty or nested group', async (t) => {
  const p = await monorepo(t, {});
  for (const checks of [[[]], [[['lint']]], [['lint', 2]]]) {
    await writeFile(join(p.cwd, 'dev-toolkit.config.json'), JSON.stringify({ checks }));
    assert.equal(p.run('validate').status, 2);
  }
});
