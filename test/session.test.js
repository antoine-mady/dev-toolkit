import test from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const hook = new URL('../presets/claude/hooks/prepare-session.sh', import.meta.url).pathname;
const OWNED = 'https://github.com/antoine-mady/demo';

/** A session folder with a fake npm (it writes its arguments) and a fake Node 99 in the place of the cloud image. */
async function session(t) {
  const base = await mkdtemp(join(tmpdir(), 'dev-toolkit-session-'));
  t.after(() => rm(base, { recursive: true, force: true }));
  const cwd = join(base, 'work');
  await mkdir(join(base, 'bin'), { recursive: true });
  await mkdir(join(base, 'opt/node99/bin'), { recursive: true });
  await mkdir(cwd);
  const executable = async (path, body) => { await writeFile(path, `#!/bin/sh\n${body}\n`); await chmod(path, 0o755); };
  await executable(join(base, 'bin/npm'), `echo "$PWD $*" >> "${base}/npm.log"; echo noise; exit \${NPM_EXIT:-0}`);
  await executable(join(base, 'opt/node99/bin/node'), 'echo 99');
  return {
    cwd,
    async repo(dir, { remote = OWNED, nvmrc = '99' } = {}) {
      const path = join(cwd, dir);
      await mkdir(path, { recursive: true });
      for (const [name, text] of Object.entries({ 'package.json': '{}', 'package-lock.json': '{}', '.nvmrc': nvmrc })) {
        await writeFile(join(path, name), text);
      }
      spawnSync('git', ['init', '-q'], { cwd: path });
      spawnSync('git', ['remote', 'add', 'origin', remote], { cwd: path });
      return path;
    },
    run(env = {}) {
      return spawnSync('sh', [hook], {
        cwd,
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${join(base, 'bin')}:${process.env.PATH}`,
          CLAUDE_CODE_REMOTE: 'true',
          CLAUDE_ENV_FILE: join(base, 'env'),
          DEV_TOOLKIT_NODE_ROOT: join(base, 'opt'),
          ...env,
        },
      });
    },
    read: (name) => readFile(join(base, name), 'utf8').catch(() => ''),
  };
}

test('one repository: the session gets its Node and its dependencies', { skip: process.platform === 'win32' }, async (t) => {
  const s = await session(t);
  await s.repo('.');
  const r = s.run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(await s.read('npm.log'), /work ci /);
  assert.match(await s.read('env'), /^export PATH=".*node99\/bin:\$PATH"$/m);
  assert.match(r.stdout, /git hooks are active/);
  assert.doesNotMatch(r.stdout, /noise/);
});

test('a repository without a lock file has nothing to install', { skip: process.platform === 'win32' }, async (t) => {
  const s = await session(t);
  await rm(join(await s.repo('.'), 'package-lock.json'));
  assert.doesNotMatch(s.run().stdout, /dependencies|npm ci/i);
  assert.equal(await s.read('npm.log'), '');
});

test('a failed install does not fail the session, and says what is missing', { skip: process.platform === 'win32' }, async (t) => {
  const s = await session(t);
  await s.repo('.');
  const r = s.run({ NPM_EXIT: '1' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /NOT installed/);
});

test('several repositories: nothing is installed, the missing ones are named', { skip: process.platform === 'win32' }, async (t) => {
  const s = await session(t);
  await s.repo('one');
  await mkdir(join(await s.repo('two'), 'node_modules'));
  await s.repo('stranger', { remote: 'https://github.com/someone/antoine-mady' });
  const r = s.run();
  assert.equal(await s.read('npm.log'), '');
  assert.match(r.stdout, /not installed in: one\./);
});

test('nothing happens locally, for the repository of someone else, or next to its own hook', { skip: process.platform === 'win32' }, async (t) => {
  const local = await session(t);
  await local.repo('.');
  assert.equal(local.run({ CLAUDE_CODE_REMOTE: '' }).stdout, '');
  const stranger = await session(t);
  await stranger.repo('.', { remote: 'https://github.com/someone/demo' });
  assert.equal(stranger.run().stdout, '');
  const own = await session(t);
  await mkdir(join(await own.repo('.'), '.claude'));
  await writeFile(join(own.cwd, '.claude/settings.json'), '{"hooks":{"SessionStart":[]}}');
  own.run();
  for (const s of [local, stranger, own]) assert.equal(await s.read('npm.log'), '');
});
