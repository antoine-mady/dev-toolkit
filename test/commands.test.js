import test from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findForbiddenTrailers } from '../presets/trailers.mjs';
import { createCommitlintConfig } from '../presets/commitlint.mjs';
import { createLintStagedConfig } from '../presets/lint-staged.mjs';
import prettierConfig from '../presets/prettier.mjs';

const sourceCli = new URL('../bin/dev-toolkit.js', import.meta.url).pathname;
const vendoredCli = '.dev-toolkit/bin/dev-toolkit.js';

async function project(scripts = {}) {
  const cwd = await mkdtemp(join(tmpdir(), 'dev-toolkit-cmd-'));
  await writeFile(join(cwd, 'package.json'), JSON.stringify({ private: true, scripts }));
  const run = (cli, ...args) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
  return {
    cwd,
    sync: (...args) => run(sourceCli, 'sync', ...args),
    vendored: (...args) => run(join(cwd, vendoredCli), ...args),
    source: (...args) => run(sourceCli, ...args),
    git: (...args) => {
      const r = spawnSync('git', args, { cwd, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout.trim();
    },
    cleanup: () => rm(cwd, { recursive: true, force: true }),
  };
}

test('sync vendors CLI and presets and writes a lock file', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  const r = p.sync();
  assert.equal(r.status, 0, r.stderr);
  const lock = JSON.parse(await readFile(join(p.cwd, '.dev-toolkit/lock.json'), 'utf8'));
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(lock.version, pkg.version);
  for (const rel of ['bin/dev-toolkit.js', 'presets/eslint.mjs', 'presets/commitlint.mjs', 'presets/editorconfig', 'presets/trailers.mjs']) {
    assert.match(lock.files[rel], /^sha256:[0-9a-f]{64}$/, rel);
  }
  assert.equal(p.vendored('--version').stdout.trim(), pkg.version);
});

test('sync --json reports a machine-readable result', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  const r = p.sync('--json');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(JSON.parse(r.stdout).files > 5);
});

test('sync refuses to run from a vendored copy', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  p.sync();
  const r = p.vendored('sync');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /dev-toolkit checkout/);
});

test('sync --init creates thin root files once and never overwrites', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  assert.equal(p.sync('--init').status, 0);
  const eslintPath = join(p.cwd, 'eslint.config.mjs');
  assert.match(await readFile(eslintPath, 'utf8'), /createEslintConfig/);
  assert.ok(await readFile(join(p.cwd, '.husky/commit-msg'), 'utf8'));
  await writeFile(eslintPath, '// customised\n');
  const again = p.sync('--init', '--json');
  assert.equal(JSON.parse(again.stdout).created.length, 0);
  assert.equal(await readFile(eslintPath, 'utf8'), '// customised\n');
});

test('sync prunes files removed upstream', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  p.sync();
  const lockPath = join(p.cwd, '.dev-toolkit/lock.json');
  const lock = JSON.parse(await readFile(lockPath, 'utf8'));
  lock.files['presets/gone.mjs'] = 'sha256:x';
  await writeFile(lockPath, JSON.stringify(lock));
  await writeFile(join(p.cwd, '.dev-toolkit/presets/gone.mjs'), 'x');
  p.sync();
  await assert.rejects(readFile(join(p.cwd, '.dev-toolkit/presets/gone.mjs')));
});

test('sync --check passes when in sync (vendored and source)', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  p.sync();
  assert.equal(p.vendored('sync', '--check').status, 0);
  assert.equal(p.source('sync', '--check').status, 0);
});

test('sync --check fails on modified, missing and unmanaged files', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  p.sync();
  await writeFile(join(p.cwd, '.dev-toolkit/presets/prettier.mjs'), 'export default {};\n');
  await rm(join(p.cwd, '.dev-toolkit/presets/vitest.mjs'));
  await writeFile(join(p.cwd, '.dev-toolkit/presets/extra.mjs'), '');
  const r = p.vendored('sync', '--check', '--json');
  assert.equal(r.status, 1);
  const report = JSON.parse(r.stdout);
  assert.deepEqual(report.modified, ['presets/prettier.mjs']);
  assert.deepEqual(report.missing, ['presets/vitest.mjs']);
  assert.deepEqual(report.extra, ['presets/extra.mjs']);
  assert.equal(report.ok, false);
});

test('sync --check fails without a lock file', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  const r = p.source('sync', '--check');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /lock\.json not found/);
});

test('sync --check from a checkout detects an outdated vendored copy', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  p.sync();
  const lockPath = join(p.cwd, '.dev-toolkit/lock.json');
  const lock = JSON.parse(await readFile(lockPath, 'utf8'));
  delete lock.files['presets/vitest.mjs'];
  await rm(join(p.cwd, '.dev-toolkit/presets/vitest.mjs'));
  await writeFile(lockPath, JSON.stringify(lock));
  const r = p.source('sync', '--check', '--json');
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).outdated, true);
});

test('doctor reports an unsynced project without failing', async (t) => {
  const p = await project({ lint: 'echo' });
  t.after(p.cleanup);
  const r = p.source('doctor');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /not synced/);
});

test('doctor reports drift, missing peers and root files', async (t) => {
  const p = await project({ lint: 'echo' });
  t.after(p.cleanup);
  p.sync();
  let r = p.vendored('doctor', '--json');
  assert.equal(r.status, 0, r.stderr);
  const ok = JSON.parse(r.stdout);
  assert.ok(ok.missingPeers.eslint.includes('typescript-eslint'));
  assert.equal(ok.rootFiles.find((f) => f.name === 'eslint.config.mjs').present, false);
  await writeFile(join(p.cwd, '.dev-toolkit/presets/eslint.mjs'), '// edited\n');
  r = p.vendored('doctor');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /modified: presets\/eslint\.mjs/);
});

test('trailer detector flags tool attribution and ignores normal trailers', () => {
  for (const bad of [
    'feat: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>',
    'feat: x\n\nco-authored-by: GitHub Copilot <c@x>',
    'feat: x\n\nCo-authored-by: Cursor Agent <c@x>',
    'feat: x\n\nClaude-Session: https://claude.ai/code/session_1',
    'feat: x\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)',
  ]) assert.ok(findForbiddenTrailers(bad).length > 0, bad);
  for (const good of [
    'feat: x',
    'feat: x\n\nCo-authored-by: Jane Doe <jane@example.com>',
    'fix: mention claude in subject only',
  ]) assert.deepEqual(findForbiddenTrailers(good), [], good);
});

test('commitlint preset wires the closed scope list and the attribution rule', () => {
  const config = createCommitlintConfig({ scopes: ['repo', 'api'] });
  assert.deepEqual(config.rules['scope-enum'], [2, 'always', ['repo', 'api']]);
  const rule = config.plugins[0].rules['no-tool-attribution'];
  assert.equal(rule({ raw: 'feat: x\n\nClaude-Session: y' })[0], false);
  assert.equal(rule({ raw: 'feat: x' })[0], true);
  assert.equal('scope-enum' in createCommitlintConfig().rules, false);
});

async function repoWithCommits(p, messages) {
  p.git('init', '-q', '-b', 'main');
  p.git('config', 'user.email', 't@example.com');
  p.git('config', 'user.name', 'T');
  p.git('commit', '-q', '--allow-empty', '-m', 'chore: base');
  const base = p.git('rev-parse', 'HEAD');
  for (const message of messages) p.git('commit', '-q', '--allow-empty', '-m', message);
  return base;
}

async function fakeCommitlint(p, exitCode) {
  const bin = join(p.cwd, 'node_modules/.bin');
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, 'commitlint'), `#!/bin/sh\necho "fake commitlint $@"\nexit ${exitCode}\n`);
  await chmod(join(bin, 'commitlint'), 0o755);
}

test('commits --trailers-only passes for clean history', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  const base = await repoWithCommits(p, ['feat(repo): one', 'fix(repo): two']);
  const r = p.source('commits', '--from', base, '--trailers-only', '--json');
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.commits, 2);
  assert.equal(out.ok, true);
});

test('commits fails on a tool-attribution trailer and names the commit', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  const base = await repoWithCommits(p, ['feat: ok', 'feat: bad\n\nCo-Authored-By: Claude <noreply@anthropic.com>']);
  const r = p.source('commits', '--from', base, '--trailers-only');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /tool attribution/);
});

test('commits delegates to commitlint and propagates its failure', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  const base = await repoWithCommits(p, ['feat: ok']);
  await fakeCommitlint(p, 0);
  let r = p.source('commits', '--from', base);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /fake commitlint --from \w+ --to HEAD/);
  await fakeCommitlint(p, 1);
  r = p.source('commits', '--from', base, '--json');
  assert.equal(r.status, 1);
  assert.equal(JSON.parse(r.stdout).commitlint, 'failed');
});

test('commits reports usage errors with exit code 2', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  await repoWithCommits(p, []);
  assert.equal(p.source('commits').status, 2);
  assert.equal(p.source('commits', '--from', 'nope', '--trailers-only').status, 2);
  assert.equal(p.source('commits', '--from', 'HEAD', '--bogus').status, 2);
  const r = p.source('commits', '--from', 'HEAD');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /commitlint is not installed/);
});

test('doctor --json keeps the check list', async (t) => {
  const p = await project({ lint: 'echo' });
  t.after(p.cleanup);
  const out = JSON.parse(p.source('doctor', '--json').stdout);
  assert.deepEqual(out.checks.find((c) => c.name === 'lint'), { name: 'lint', defined: true });
});

test('lint-staged preset honours custom globs and can drop tools', () => {
  const config = createLintStagedConfig({ code: '*.ts', data: '*.json' });
  assert.deepEqual(Object.keys(config), ['*.ts', '*.json']);
  assert.deepEqual(config['*.ts'], ['eslint --fix --no-warn-ignored', 'prettier --write']);
  assert.deepEqual(createLintStagedConfig({ prettier: false })['*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'], [
    'eslint --fix --no-warn-ignored',
  ]);
});

test('sync vendors the shared agent rules and --init adds the skill and an import', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  assert.equal(p.sync('--init').status, 0);
  assert.match(await readFile(join(p.cwd, '.dev-toolkit/presets/claude/rules.md'), 'utf8'), /Never weaken a rule/);
  assert.match(await readFile(join(p.cwd, '.claude/skills/validate/SKILL.md'), 'utf8'), /^---\nname: validate/);
  assert.equal((await readFile(join(p.cwd, 'CLAUDE.md'), 'utf8')).trim(), '@.dev-toolkit/presets/claude/rules.md');
  assert.equal(JSON.parse(p.vendored('doctor', '--json').stdout).claudeImport, true);
});

test('an existing CLAUDE.md is never edited; doctor and sync point out the missing import', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  await writeFile(join(p.cwd, 'CLAUDE.md'), '@AGENTS.md\n');
  const r = p.sync('--init');
  assert.match(r.stdout, /add the line/);
  assert.equal(await readFile(join(p.cwd, 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n');
  const doctor = p.vendored('doctor');
  assert.equal(doctor.status, 0);
  assert.match(doctor.stdout, /does not import/);
});

test('--init and doctor accept an existing config under another extension', async (t) => {
  const p = await project();
  t.after(p.cleanup);
  await writeFile(join(p.cwd, 'eslint.config.js'), '// mine\n');
  await writeFile(join(p.cwd, '.prettierrc.json'), '{}\n');
  const out = JSON.parse(p.sync('--init', '--json').stdout);
  assert.ok(!out.created.includes('eslint.config.mjs'));
  assert.ok(!out.created.includes('prettier.config.mjs'));
  await assert.rejects(readFile(join(p.cwd, 'eslint.config.mjs')));
  const files = JSON.parse(p.vendored('doctor', '--json').stdout).rootFiles;
  assert.equal(files.find((f) => f.name === 'eslint.config.mjs').present, true);
});

async function installedProject() {
  const p = await project();
  const pkgDir = join(p.cwd, 'node_modules/@antoine-mady/dev-toolkit');
  await mkdir(pkgDir, { recursive: true });
  const root = new URL('..', import.meta.url).pathname;
  for (const entry of ['bin', 'presets', 'package.json']) {
    spawnSync('cp', ['-R', join(root, entry), join(pkgDir, entry)]);
  }
  const bin = join(pkgDir, 'bin/dev-toolkit.js');
  return { ...p, dep: (...args) => spawnSync(process.execPath, [bin, ...args], { cwd: p.cwd, encoding: 'utf8' }) };
}

test('dependency mode: init writes root files that import the package, sync is refused', async (t) => {
  const p = await installedProject();
  t.after(p.cleanup);
  const r = p.dep('init');
  assert.equal(r.status, 0, r.stderr);
  assert.match(await readFile(join(p.cwd, 'eslint.config.mjs'), 'utf8'), /from '@antoine-mady\/dev-toolkit\/presets\/eslint\.mjs'/);
  assert.match(await readFile(join(p.cwd, '.husky/pre-commit'), 'utf8'), /node_modules\/@antoine-mady\/dev-toolkit\/presets\/husky\/pre-commit/);
  assert.match(await readFile(join(p.cwd, 'CLAUDE.md'), 'utf8'), /^@node_modules\/@antoine-mady\/dev-toolkit\/presets\/claude\/rules\.md/);
  const sync = p.dep('sync');
  assert.equal(sync.status, 2);
  assert.match(sync.stderr, /installed as a dependency/);
});

test('dependency mode: sync --check and doctor report a clean install', async (t) => {
  const p = await installedProject();
  t.after(p.cleanup);
  p.dep('init');
  assert.equal(JSON.parse(p.dep('sync', '--check', '--json').stdout).mode, 'dependency');
  const doctor = JSON.parse(p.dep('doctor', '--json').stdout);
  assert.equal(doctor.ok, true);
  assert.equal(doctor.sync.mode, 'dependency');
  assert.equal(doctor.claudeImport, true);
  assert.equal(p.source('init').status, 2); // init is not for vendored/checkout use
});

test('presets carry the house style', () => {
  const { semi, singleQuote, trailingComma, quoteProps, printWidth } = prettierConfig;
  assert.deepEqual(
    { semi, singleQuote, trailingComma, quoteProps, printWidth },
    { semi: false, singleQuote: true, trailingComma: 'es5', quoteProps: 'consistent', printWidth: 100 },
  );
  assert.deepEqual(createCommitlintConfig().rules['header-max-length'], [2, 'always', 72]);
  assert.deepEqual(createCommitlintConfig({ rules: { 'header-max-length': [0] } }).rules['header-max-length'], [0]);
  assert.ok(!Object.keys(createLintStagedConfig()).some((glob) => glob.includes('md')));
});

test('init installs what makes the hooks run and turns attribution off', async (t) => {
  const p = await installedProject();
  t.after(p.cleanup);
  p.git('init', '-q');
  const out = JSON.parse(p.dep('init', '--json').stdout);
  const read = (name) => readFile(join(p.cwd, name), 'utf8');
  assert.equal(JSON.parse(await read('package.json')).scripts.prepare, 'husky || true');
  assert.match(await read('.husky/pre-push'), /presets\/husky\/pre-push/);
  assert.match(await read('.npmrc'), /^allow-git=root$/m);
  assert.equal((await read('.nvmrc')).trim(), '24');
  assert.equal(JSON.parse(await read('.claude/settings.json')).attribution.commit, '');
  assert.ok(out.gaps.some((gap) => gap.includes('npm run prepare')), out.gaps.join('\n'));
  p.git('config', 'core.hooksPath', '.husky/_');
  assert.ok(!JSON.parse(p.dep('doctor', '--json').stdout).gaps.some((gap) => gap.includes('hooks')));
});

test('init leaves the files of the project alone and says what they miss', async (t) => {
  const p = await installedProject();
  t.after(p.cleanup);
  const manifest = '{\n    "scripts": {\n        "prepare": "npm run build"\n    }\n}\n';
  await writeFile(join(p.cwd, 'package.json'), manifest);
  await writeFile(join(p.cwd, '.npmrc'), 'engine-strict=true\n');
  await mkdir(join(p.cwd, '.claude'));
  await writeFile(join(p.cwd, '.claude/settings.json'), '{}\n');
  const { gaps } = JSON.parse(p.dep('init', '--json').stdout);
  assert.equal(await readFile(join(p.cwd, 'package.json'), 'utf8'), manifest);
  assert.equal(await readFile(join(p.cwd, '.npmrc'), 'utf8'), 'engine-strict=true\n');
  assert.equal(await readFile(join(p.cwd, '.claude/settings.json'), 'utf8'), '{}\n');
  for (const word of ['prepare', 'engines', 'allow-git', 'attribution']) {
    assert.ok(gaps.some((gap) => gap.includes(word)), word);
  }
});

test('the pre-push hook runs the validation and refuses a push that fails it', async (t) => {
  const p = await installedProject();
  t.after(p.cleanup);
  p.dep('init');
  const push = async (lint) => {
    await writeFile(join(p.cwd, 'package.json'), JSON.stringify({ scripts: { lint } }));
    return spawnSync('sh', ['.husky/pre-push'], { cwd: p.cwd, encoding: 'utf8' }).status;
  };
  assert.equal(await push('exit 0'), 0);
  assert.notEqual(await push('exit 3'), 0);
});

test('init takes a configuration written in package.json for what it is', async (t) => {
  const p = await installedProject();
  t.after(p.cleanup);
  await writeFile(join(p.cwd, 'package.json'), JSON.stringify({ prettier: '@adonisjs/prettier-config' }));
  const { created } = JSON.parse(p.dep('init', '--json').stdout);
  assert.ok(!created.includes('prettier.config.mjs'));
  assert.ok(created.includes('commitlint.config.mjs'));
});
