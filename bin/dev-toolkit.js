#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { chmod, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { branchProblem, pushedBranches } from './lib/branches.mjs';
import { stripAttribution } from './lib/description.mjs';
import { runNpmScript, runTogether } from './lib/runner.mjs';
import { dependencyMap, findWorkspaces, sortByDependencies } from './lib/workspaces.mjs';

// A nested list is a group: its checks run at the same time. These three only read the sources.
const DEFAULT_CHECKS = [['lint', 'format:check', 'typecheck'], 'test', 'build'];
const root = process.cwd();
const here = dirname(fileURLToPath(import.meta.url));
const selfRoot = resolve(here, '..'); // toolkit checkout, or <project>/.dev-toolkit when vendored
const LOCK_PATH = '.dev-toolkit/lock.json';
// Installed from npm/git into node_modules (no vendoring, no lock), or run from a checkout / vendored copy.
const DEPENDENCY = selfRoot.split(sep).includes('node_modules');
const PACKAGE_NAME = '@antoine-mady/dev-toolkit';
const PRESETS_REF = DEPENDENCY ? `${PACKAGE_NAME}/presets` : './.dev-toolkit/presets'; // import specifier
const PRESETS_DIR = DEPENDENCY ? `node_modules/${PACKAGE_NAME}/presets` : '.dev-toolkit/presets'; // file path
const SYNCED_DIRS = ['bin', 'presets'];
const [command = 'help', ...args] = process.argv.slice(2);

async function readJson(path, fallback) {
  let raw;
  try { raw = await readFile(path, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
  try { return JSON.parse(raw); }
  catch (error) { throw new Error(`Invalid JSON in ${path}: ${error.message}`, { cause: error }); }
}

function parseConfig(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('dev-toolkit.config.json must contain a JSON object');
  }
  const isName = (item) => typeof item === 'string' && item.trim() !== '';
  const isStep = (item) => isName(item) || (Array.isArray(item) && item.length > 0 && item.every(isName));
  if (value.checks !== undefined &&
      (!Array.isArray(value.checks) || value.checks.length === 0 || !value.checks.every(isStep))) {
    throw new Error('"checks" must be a non-empty array of script names, or of groups of script names to run in parallel');
  }
  if (value.skipMissing !== undefined && typeof value.skipMissing !== 'boolean') {
    throw new Error('"skipMissing" must be a boolean');
  }
  const { branches = {} } = value;
  const isNames = (list) => list === undefined || (Array.isArray(list) && list.every(isName));
  if (!branches || typeof branches !== 'object' || Array.isArray(branches) || !isNames(branches.types) || !isNames(branches.allow)) {
    throw new Error('"branches" must be an object with "types" and "allow", two arrays of names');
  }
  return { checks: value.checks ?? DEFAULT_CHECKS, skipMissing: value.skipMissing ?? true, branches };
}

const sha = (buffer) => `sha256:${createHash('sha256').update(buffer).digest('hex')}`;
const posix = (p) => p.split(sep).join('/');
const print = (value) => console.log(JSON.stringify(value, null, 2));

/** Parses `--name value` / `--flag` options; throws on anything unknown. */
function parseArgs(argv, { flags = [], values = [] }) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const [name, inline] = arg.split(/=(.*)/s, 2);
    if (flags.includes(name)) out[name.slice(2)] = true;
    else if (values.includes(name)) {
      const value = inline ?? argv[++i];
      if (!value || value.startsWith('--')) throw new Error(`${name} requires a value`);
      out[name.slice(2)] = value;
    } else throw new Error(`Unknown option: ${arg}`);
  }
  return out;
}

async function listFiles(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await listFiles(full, base)));
    else if (entry.isFile()) out.push(posix(relative(base, full)));
  }
  return out.sort();
}

const isSource = () => !DEPENDENCY && existsSync(join(selfRoot, 'package.json')) && existsSync(join(selfRoot, 'presets'));
const exists = (path) => stat(path).then(() => true, () => false);

async function hashTree(base, rels) {
  const files = {};
  for (const rel of rels) files[rel] = sha(await readFile(join(base, rel)));
  return files;
}

async function sourceFiles() {
  const rels = [];
  for (const dir of SYNCED_DIRS) {
    for (const rel of await listFiles(join(selfRoot, dir))) rels.push(`${dir}/${rel}`);
  }
  return rels.sort();
}

/** Compares the vendored files in `.dev-toolkit/` with `expected` ({rel: hash}). */
async function diffTree(vendorDir, expected) {
  const modified = [], missing = [];
  for (const [rel, hash] of Object.entries(expected)) {
    const path = join(vendorDir, rel);
    if (!(await exists(path))) missing.push(rel);
    else if (sha(await readFile(path)) !== hash) modified.push(rel);
  }
  const extra = [];
  for (const dir of SYNCED_DIRS) {
    const base = join(vendorDir, dir);
    if (!(await exists(base))) continue;
    for (const rel of await listFiles(base)) if (!(`${dir}/${rel}` in expected)) extra.push(`${dir}/${rel}`);
  }
  return { modified, missing, extra };
}

async function readLock() {
  return readJson(resolve(root, LOCK_PATH), null);
}

async function toolkitVersion() {
  if (isSource() || DEPENDENCY) return (await readJson(join(selfRoot, 'package.json'), {})).version;
  return (await readLock())?.version ?? 'unknown';
}

const INIT_FILES = {
  'prettier.config.mjs': 'presets/init/prettier.config.mjs.tpl',
  'eslint.config.mjs': 'presets/init/eslint.config.mjs.tpl',
  'commitlint.config.mjs': 'presets/init/commitlint.config.mjs.tpl',
  'lint-staged.config.mjs': 'presets/init/lint-staged.config.mjs.tpl',
  '.editorconfig': 'presets/editorconfig',
  '.husky/pre-commit': 'presets/init/husky-pre-commit',
  '.husky/commit-msg': 'presets/init/husky-commit-msg',
  '.husky/pre-push': 'presets/init/husky-pre-push',
  '.npmrc': 'presets/init/npmrc',
  '.nvmrc': 'presets/init/nvmrc',
  '.prettierignore': 'presets/init/prettierignore',
  '.claude/settings.json': 'presets/init/claude-settings.json',
  '.claude/skills/validate/SKILL.md': 'presets/claude/skills/validate/SKILL.md',
  'CLAUDE.md': 'presets/init/CLAUDE.md.tpl',
};
// A thin root file counts as present under any extension the tool itself would load.
const ALIASES = {
  'prettier.config.mjs': ['prettier.config.js', 'prettier.config.cjs', '.prettierrc', '.prettierrc.json', '.prettierrc.js', '.prettierrc.mjs', '.prettierrc.yaml', '.prettierrc.yml'],
  'eslint.config.mjs': ['eslint.config.js', 'eslint.config.cjs', 'eslint.config.ts', 'eslint.config.mts'],
  'commitlint.config.mjs': ['commitlint.config.js', 'commitlint.config.cjs', 'commitlint.config.ts', '.commitlintrc', '.commitlintrc.json', '.commitlintrc.js'],
  'lint-staged.config.mjs': ['lint-staged.config.js', 'lint-staged.config.cjs', '.lintstagedrc', '.lintstagedrc.json', '.lintstagedrc.js', '.lintstagedrc.mjs'],
};
// ...or as a key of package.json.
const PACKAGE_KEYS = {
  'prettier.config.mjs': 'prettier',
  'commitlint.config.mjs': 'commitlint',
  'lint-staged.config.mjs': 'lint-staged',
};
const hasRootFile = async (name) =>
  [name, ...(ALIASES[name] ?? [])].some((file) => existsSync(resolve(root, file))) ||
  (name in PACKAGE_KEYS && PACKAGE_KEYS[name] in (await readJson(resolve(root, 'package.json'), {})));
const CLAUDE_IMPORT = `@${PRESETS_DIR}/claude/rules.md`;
const render = (text) => text.replaceAll('{{PRESETS_REF}}', PRESETS_REF).replaceAll('{{PRESETS_DIR}}', PRESETS_DIR);

async function writeInitFiles() {
  const created = [];
  for (const [dest, src] of Object.entries(INIT_FILES)) {
    const target = resolve(root, dest);
    if (await hasRootFile(dest)) continue;
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, render(await readFile(join(selfRoot, src), 'utf8')));
    if (dest.startsWith('.husky/')) await chmod(target, 0o755);
    created.push(dest);
  }
  if (await addPrepareScript()) created.push(`package.json: "prepare": "${PREPARE}"`);
  return created;
}

// `|| true`: an install without the dev dependencies has no husky, and must not fail for it.
const PREPARE = 'husky || true';

/** husky only activates the hooks when `prepare` runs it. An existing `prepare` is left alone: `findGaps` reports it. */
async function addPrepareScript() {
  const path = resolve(root, 'package.json');
  const pkg = await readJson(path, null);
  if (!pkg || pkg.scripts?.prepare) return false;
  const indent = (await readFile(path, 'utf8')).match(/^[ \t]+(?=")/m)?.[0] ?? 2;
  pkg.scripts = { ...pkg.scripts, prepare: PREPARE };
  await writeFile(path, `${JSON.stringify(pkg, null, indent)}\n`);
  return true;
}

/** Undefined outside a git repository. husky 9 points `core.hooksPath` at `.husky/_`. */
function hooksActive() {
  const gitOutput = (...argv) => spawnSync('git', argv, { cwd: root, encoding: 'utf8' });
  if (gitOutput('rev-parse', '--git-dir').status !== 0) return undefined;
  return /(^|\/)\.husky(\/_)?\/?$/.test(gitOutput('config', '--get', 'core.hooksPath').stdout.trim());
}

/** What `init` cannot write because the file already belongs to the project, or what remains to be run. */
async function findGaps() {
  const gaps = [];
  const pkg = await readJson(resolve(root, 'package.json'), {});
  const settings = await readJson(resolve(root, '.claude/settings.json'), {});
  const npmrc = await readFile(resolve(root, '.npmrc'), 'utf8').catch(() => '');
  if (!/\bhusky\b/.test(pkg.scripts?.prepare ?? '')) {
    gaps.push('the "prepare" script does not run husky: git hooks are not installed by `npm install`');
  } else if (hooksActive() === false) gaps.push('git hooks are not active: run `npm run prepare`');
  const prePush = await readFile(resolve(root, '.husky/pre-push'), 'utf8').catch(() => null);
  if (prePush && !/husky\/pre-push|dev-toolkit(?:\.js)? branch/.test(prePush)) {
    gaps.push(`.husky/pre-push does not check the names of the branches: replace its call to validate with \`sh ${PRESETS_DIR}/husky/pre-push\``);
  }
  if (!pkg.engines?.node) gaps.push('package.json has no "engines.node": no Node version is required');
  if (DEPENDENCY && !/^\s*allow-git\s*=\s*(root|all)\s*$/m.test(npmrc)) {
    gaps.push('.npmrc does not set `allow-git=root`: npm 12 refuses to install the toolkit');
  }
  if (settings.attribution?.commit !== '' || settings.attribution?.pr !== '') {
    gaps.push('.claude/settings.json does not turn attribution off (`"attribution": { "commit": "", "pr": "", "sessionUrl": false }`)');
  }
  if (!(await hasClaudeImport())) {
    gaps.push(`CLAUDE.md does not import the shared agent rules: add the line \`${CLAUDE_IMPORT}\``);
  }
  return gaps;
}

async function syncCommand(argv) {
  const opts = parseArgs(argv, { flags: ['--check', '--init', '--json'] });
  if (opts.check) return syncCheck(opts);
  if (DEPENDENCY) {
    throw new Error('sync vendors the toolkit into a project; this copy is installed as a dependency. Update it with npm and use `dev-toolkit init` for missing root files.');
  }
  if (!isSource()) {
    throw new Error(
      'sync must run from a dev-toolkit checkout (it has no credentials to fetch one): ' +
        'node /path/to/dev-toolkit/bin/dev-toolkit.js sync   (run from the consumer root)',
    );
  }
  if (resolve(root) === selfRoot) throw new Error('Run sync from the consumer project root, not the toolkit itself');
  const rels = await sourceFiles();
  const vendorDir = resolve(root, '.dev-toolkit');
  const previous = (await readLock())?.files ?? {};
  for (const rel of rels) {
    const target = join(vendorDir, rel);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, await readFile(join(selfRoot, rel)));
  }
  const removed = Object.keys(previous).filter((rel) => !rels.includes(rel));
  for (const rel of removed) await rm(join(vendorDir, rel), { force: true });
  await chmod(join(vendorDir, 'bin/dev-toolkit.js'), 0o755);
  const files = await hashTree(vendorDir, rels);
  const lock = { version: await toolkitVersion(), files };
  await writeFile(resolve(root, LOCK_PATH), `${JSON.stringify(lock, null, 2)}\n`);

  const created = opts.init ? await writeInitFiles() : [];
  const claudeImport = await hasClaudeImport();
  const gaps = await findGaps();
  const result = { version: lock.version, files: rels.length, removed, created, claudeImport, gaps };
  if (opts.json) print(result);
  else {
    console.log(`Synced dev-toolkit ${lock.version}: ${rels.length} files, ${removed.length} removed`);
    for (const dest of created) console.log(`  created ${dest}`);
    for (const gap of gaps) console.log(`  to do: ${gap}`);
  }
}

async function hasClaudeImport() {
  const text = await readFile(resolve(root, 'CLAUDE.md'), 'utf8').catch(() => '');
  return text.split('\n').some((line) => [CLAUDE_IMPORT, '@.dev-toolkit/presets/claude/rules.md'].includes(line.trim()));
}

async function initCommand(argv) {
  const opts = parseArgs(argv, { flags: ['--json'] });
  if (!DEPENDENCY) throw new Error('init is for projects that install the toolkit as a dependency; vendored projects use `sync --init`.');
  const created = await writeInitFiles();
  const claudeImport = await hasClaudeImport();
  const gaps = await findGaps();
  if (opts.json) print({ version: await toolkitVersion(), created, claudeImport, gaps });
  else {
    for (const dest of created) console.log(`created ${dest}`);
    if (!created.length) console.log('nothing to create: every root file already exists');
    for (const gap of gaps) console.log(`to do: ${gap}`);
  }
}

async function syncCheck(opts) {
  if (DEPENDENCY) {
    const version = await toolkitVersion();
    if (opts.json) print({ ok: true, mode: 'dependency', version });
    else console.log(`✓ dev-toolkit ${version} is installed as a dependency: nothing is vendored, nothing to check`);
    return;
  }
  const lock = await readLock();
  const problems = [];
  let report = { ok: false, version: null, modified: [], missing: [], extra: [], outdated: false };
  if (!lock) problems.push(`${LOCK_PATH} not found — run \`dev-toolkit sync\` from a toolkit checkout`);
  else {
    const diff = await diffTree(resolve(root, '.dev-toolkit'), lock.files);
    report = { ...report, version: lock.version, ...diff };
    for (const rel of diff.modified) problems.push(`modified: .dev-toolkit/${rel}`);
    for (const rel of diff.missing) problems.push(`missing: .dev-toolkit/${rel}`);
    for (const rel of diff.extra) problems.push(`unmanaged file: .dev-toolkit/${rel}`);
    if (isSource() && resolve(root) !== selfRoot) {
      const upstream = await hashTree(selfRoot, await sourceFiles());
      const same = JSON.stringify(upstream) === JSON.stringify(lock.files);
      if (!same) {
        report.outdated = true;
        problems.push(`outdated: lock ${lock.version} differs from toolkit checkout ${await toolkitVersion()}`);
      }
    }
  }
  report.ok = problems.length === 0;
  if (opts.json) print({ ...report, problems });
  else if (report.ok) console.log(`✓ .dev-toolkit is in sync (version ${report.version})`);
  else {
    for (const problem of problems) console.error(`✗ ${problem}`);
    console.error('Fix: re-run `dev-toolkit sync` from a toolkit checkout and commit the result.');
  }
  process.exitCode = report.ok ? 0 : 1;
}

function resolvablePeers(names) {
  const req = createRequire(resolve(root, 'package.json'));
  return names.filter((name) => {
    try { req.resolve(`${name}/package.json`); return true; }
    catch (error) {
      if (error.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED') return true;
      return false;
    }
  });
}

async function doctorCommand(argv) {
  const opts = parseArgs(argv, { flags: ['--json'] });
  const pkg = await readJson(resolve(root, 'package.json'), {});
  const config = parseConfig(await readJson(resolve(root, 'dev-toolkit.config.json'), {}));
  const scripts = pkg.scripts ?? {};
  const checks = config.checks.flat().map((name) => ({ name, defined: Boolean(scripts[name]) }));
  const lock = await readLock();
  const version = DEPENDENCY ? await toolkitVersion() : lock?.version ?? null;
  const sync = { mode: DEPENDENCY ? 'dependency' : 'vendored', synced: DEPENDENCY || Boolean(lock), version, modified: [], missing: [], extra: [] };
  const peers = {};
  if (lock || DEPENDENCY) {
    if (lock) Object.assign(sync, await diffTree(resolve(root, '.dev-toolkit'), lock.files));
    const peerMap = await readJson(DEPENDENCY ? join(selfRoot, 'presets/peers.json') : resolve(root, '.dev-toolkit/presets/peers.json'), {});
    const installed = new Set(resolvablePeers([...new Set(Object.values(peerMap).flat())]));
    for (const [preset, names] of Object.entries(peerMap)) {
      const absent = names.filter((name) => !installed.has(name));
      if (absent.length) peers[preset] = absent;
    }
  }
  const rootFiles = [];
  for (const name of Object.keys(INIT_FILES)) rootFiles.push({ name, present: await hasRootFile(name) });
  const drift = sync.modified.length + sync.missing.length + sync.extra.length > 0;
  const ok = !drift;
  const claudeImport = await hasClaudeImport();
  const gaps = await findGaps();
  if (opts.json) print({ ok, checks, sync, missingPeers: peers, rootFiles, claudeImport, gaps });
  else {
    for (const { name, defined } of checks) console.log(`${defined ? '✓' : '–'} ${name}${defined ? '' : ' (not defined)'}`);
    if (!lock && !DEPENDENCY) console.log('– presets: not synced (no .dev-toolkit/lock.json)');
    else {
      console.log(`${drift ? '✗' : '✓'} presets: toolkit ${version}${DEPENDENCY ? ' (npm dependency)' : drift ? ' — drift detected' : ' in sync'}`);
      for (const rel of sync.modified) console.log(`    modified: ${rel}`);
      for (const rel of sync.missing) console.log(`    missing: ${rel}`);
      for (const rel of sync.extra) console.log(`    unmanaged: ${rel}`);
      for (const [preset, names] of Object.entries(peers)) console.log(`– peers for ${preset} not installed: ${names.join(', ')}`);
      for (const { name, present } of rootFiles) if (!present) console.log(`– ${name} not present (dev-toolkit ${DEPENDENCY ? 'init' : 'sync --init'} creates it)`);
      for (const gap of gaps) console.log(`– ${gap}`);
    }
  }
  process.exitCode = ok ? 0 : 1;
}

function git(argv) {
  const result = spawnSync('git', argv, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`git ${argv.join(' ')} failed: ${result.stderr.trim()}`);
  return result.stdout;
}

async function commitsCommand(argv) {
  const opts = parseArgs(argv, { flags: ['--json', '--trailers-only'], values: ['--from', '--to'] });
  if (!opts.from) throw new Error('commits requires --from <rev> (and optionally --to <rev>, default HEAD)');
  const to = opts.to ?? 'HEAD';
  const { findForbiddenTrailers } = await import(pathToFileURL(join(selfRoot, 'presets/trailers.mjs')).href)
    .catch(() => { throw new Error('presets/trailers.mjs not found — run `dev-toolkit sync`'); });
  const log = git(['log', '--no-merges', '--format=%H%x1f%B%x1e', `${opts.from}..${to}`]);
  const commits = log.split('\x1e').map((entry) => entry.replace(/^\n/, '')).filter(Boolean).map((entry) => {
    const [sha1, message] = entry.split('\x1f');
    return { sha: sha1, trailers: findForbiddenTrailers(message) };
  });
  const attributed = commits.filter((commit) => commit.trailers.length);
  const result = { from: opts.from, to, commits: commits.length, trailerViolations: attributed, commitlint: 'skipped' };
  if (!opts.json) {
    for (const { sha: id, trailers } of attributed) console.error(`✗ ${id.slice(0, 10)}: tool attribution (${trailers.join(', ')})`);
  }
  let code = attributed.length ? 1 : 0;
  if (!opts['trailers-only']) {
    const bin = resolve(root, 'node_modules/.bin', process.platform === 'win32' ? 'commitlint.cmd' : 'commitlint');
    if (!existsSync(bin)) throw new Error('commitlint is not installed (npm ci first, or pass --trailers-only)');
    const run = spawnSync(bin, ['--from', opts.from, '--to', to, '--verbose'], {
      cwd: root, encoding: 'utf8', shell: process.platform === 'win32',
    });
    result.commitlint = run.status === 0 ? 'passed' : 'failed';
    if (!opts.json) { process.stdout.write(run.stdout ?? ''); process.stderr.write(run.stderr ?? ''); }
    else result.commitlintOutput = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim();
    if (run.status !== 0) code = 1;
  }
  if (opts.json) print({ ok: code === 0, ...result });
  else if (code === 0) console.log(`✓ ${commits.length} commit(s) checked (${opts.from}..${to})`);
  process.exitCode = code;
}

async function branchCommand(argv) {
  const prePush = argv[0] === '--pre-push';
  const [name] = prePush ? [] : argv;
  if (argv.length > 1 || name?.startsWith('-')) throw new Error('usage: branch [<name>] | branch --pre-push');
  const { branches } = parseConfig(await readJson(resolve(root, 'dev-toolkit.config.json'), {}));
  // Started by hand, the hook has no push to read.
  const names = prePush ? pushedBranches(process.stdin.isTTY ? '' : readFileSync(0, 'utf8')) : [name ?? currentBranch()];
  const problems = names.map((branch) => branchProblem(branch, branches)).filter(Boolean);
  for (const problem of problems) console.error(problem);
  if (problems.length) process.exitCode = 1;
  else if (!prePush) console.log(`✓ branch ${names[0]}`);
}

function currentBranch() {
  const name = git(['branch', '--show-current']).trim();
  if (!name) throw new Error('No branch is checked out: give a name');
  return name;
}

function descriptionCommand(argv) {
  const { check } = parseArgs(argv, { flags: ['--check'] });
  const text = readFileSync(0, 'utf8');
  const clean = stripAttribution(text);
  if (!check) { process.stdout.write(clean); return; }
  if (clean === text) return;
  console.error('✗ the description carries tool attribution');
  process.exitCode = 1;
}

async function validateCommand(argv) {
  const opts = parseArgs(argv, { flags: ['--dry-run'] });
  const pkg = await readJson(resolve(root, 'package.json'), {});
  const config = parseConfig(await readJson(resolve(root, 'dev-toolkit.config.json'), {}));
  const scripts = pkg.scripts ?? {};
  const missing = config.checks.flat().filter((name) => !scripts[name]);

  if (missing.length && !config.skipMissing) {
    console.error(`Missing project scripts: ${missing.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  for (const step of config.checks) {
    const names = [step].flat().filter((name) => {
      if (!scripts[name]) console.log(`Skipping ${name}: script not defined`);
      return scripts[name];
    });
    if (!names.length) continue;
    if (opts['dry-run']) {
      for (const name of names) console.log(`Would run: npm run ${name}${names.length > 1 ? ' (in parallel)' : ''}`);
      continue;
    }
    console.log(`\n▶ ${names.join(', ')}`);
    const failed = (await runStep(names)).filter(({ code }) => code !== 0);
    if (failed.length) {
      console.error('');
      for (const { name, code } of failed) console.error(`✗ ${name} failed (exit code ${code})`);
      process.exitCode = failed[0].code;
      return;
    }
  }
  if (!opts['dry-run']) console.log('\n✓ Validation complete');
}

/** A step of one check writes straight to the terminal; the checks of a group run together. */
async function runStep(names) {
  if (names.length > 1) return runTogether(names.map((name) => ({ name, args: [name] })), { cwd: root });
  return [{ name: names[0], ...(await runNpmScript([names[0]], { cwd: root })) }];
}

function parseRunArgs(argv) {
  const parsed = { positionals: [], except: [], parallel: false };
  for (let i = 0; i < argv.length; i++) {
    const [name, inline] = argv[i].split(/=(.*)/s, 2);
    if (name === '--parallel') parsed.parallel = true;
    else if (name === '--except') {
      const value = inline ?? argv[++i];
      if (!value || value.startsWith('--')) throw new Error('--except requires a workspace name');
      parsed.except.push(value);
    } else if (name.startsWith('-')) throw new Error(`Unknown option: ${argv[i]}`);
    else parsed.positionals.push(argv[i].replace(/^\.\//, '').replace(/\/$/, ''));
  }
  const [script, ...folders] = parsed.positionals;
  if (!script) throw new Error('run requires the name of an npm script');
  return { ...parsed, script, folders };
}

async function runCommand(argv) {
  const { script, folders, except, parallel } = parseRunArgs(argv);
  const all = findWorkspaces(root);
  if (!all.length) throw new Error('No workspace found: package.json declares none');
  // A filter that matches nothing is a typo: running less than asked must not look like a success.
  const unknown = [
    ...folders.filter((folder) => !all.some(({ path }) => `${path}/`.startsWith(`${folder}/`))),
    ...except.filter((name) => !all.some((workspace) => workspace.name === name)),
  ];
  if (unknown.length) throw new Error(`No workspace matches: ${unknown.join(', ')}`);

  const selected = sortByDependencies(all).filter(({ name, path, manifest }) =>
    manifest.scripts?.[script] && !except.includes(name) &&
    (!folders.length || folders.some((folder) => `${path}/`.startsWith(`${folder}/`))));
  if (!selected.length) { console.log(`No selected workspace defines "${script}"`); return; }

  const failed = parallel ? await runWorkspacesTogether(script, selected, all) : await runWorkspacesInOrder(script, selected);
  if (!failed.length) return;
  console.error(`\n✗ ${script} failed: ${failed.map(({ name }) => name).join(', ')}`);
  process.exitCode = failed[0].code;
}

async function runWorkspacesInOrder(script, workspaces) {
  for (const { name } of workspaces) {
    console.log(`\n▶ ${name}: ${script}`);
    const { code } = await runNpmScript([script, '-w', name], { cwd: root });
    if (code !== 0) return [{ name, code }];
  }
  return [];
}

async function runWorkspacesTogether(script, workspaces, all) {
  const direct = dependencyMap(all);
  const selected = new Set(workspaces.map(({ name }) => name));
  // Through a workspace that has not the script (or is filtered out), an order still holds between two that have it.
  const needs = (name, seen = new Set()) => {
    for (const other of direct.get(name)) if (!seen.has(other)) { seen.add(other); needs(other, seen); }
    return [...seen].filter((other) => selected.has(other));
  };
  const tasks = workspaces.map(({ name }) => ({ name, args: [script, '-w', name], needs: needs(name) }));
  return (await runTogether(tasks, { cwd: root })).filter(({ code }) => code !== 0);
}

function usage() {
  console.log(`Usage:
  dev-toolkit validate [--dry-run]
  dev-toolkit run <script> [folder…] [--except <workspace>]… [--parallel]
                                         (in every workspace that defines it, dependencies first)
  dev-toolkit commits --from <rev> [--to <rev>] [--trailers-only] [--json]
  dev-toolkit branch [<name>]            (checks the name of a branch, the current one by default)
  dev-toolkit description [--check]      (a pull request description on stdin: removes tool attribution, or looks for it)
  dev-toolkit sync [--init] [--json]     (run from a toolkit checkout, in the consumer root)
  dev-toolkit sync --check [--json]      (fails on drift; safe to run in CI)
  dev-toolkit init [--json]              (dependency install: create missing root files, activate the hooks)
  dev-toolkit doctor [--json]
  dev-toolkit --version | --help

Exit codes: 0 ok, 1 check failed / drift, 2 usage or configuration error.
Reads scripts from the current package.json and optional dev-toolkit.config.json.`);
}

try {
  if (command === '--help' || command === 'help') usage();
  else if (command === '--version' || command === 'version') console.log(await toolkitVersion());
  else if (command === 'doctor') await doctorCommand(args);
  else if (command === 'validate') await validateCommand(args);
  else if (command === 'run') await runCommand(args);
  else if (command === 'branch') await branchCommand(args);
  else if (command === 'description') descriptionCommand(args);
  else if (command === 'commits') await commitsCommand(args);
  else if (command === 'sync') await syncCommand(args);
  else if (command === 'init') await initCommand(args);
  else {
    usage();
    console.error(`Unknown command: ${command}`);
    process.exitCode = 2;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
