#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_CHECKS = ['lint', 'format:check', 'typecheck', 'test', 'build'];
const root = process.cwd();
const here = dirname(fileURLToPath(import.meta.url));
const selfRoot = resolve(here, '..'); // toolkit checkout, or <project>/.dev-toolkit when vendored
const LOCK_PATH = '.dev-toolkit/lock.json';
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
  if (value.checks !== undefined &&
      (!Array.isArray(value.checks) || value.checks.length === 0 ||
       value.checks.some((item) => typeof item !== 'string' || !item.trim()))) {
    throw new Error('"checks" must be a non-empty array of script names');
  }
  if (value.skipMissing !== undefined && typeof value.skipMissing !== 'boolean') {
    throw new Error('"skipMissing" must be a boolean');
  }
  return { checks: value.checks ?? DEFAULT_CHECKS, skipMissing: value.skipMissing ?? true };
}

function runScript(name) {
  return new Promise((resolvePromise) => {
    const child = spawn('npm', ['run', name], {
      cwd: root, stdio: 'inherit', shell: process.platform === 'win32',
    });
    child.on('error', (error) => {
      console.error(`Unable to run "${name}": ${error.message}`);
      resolvePromise(1);
    });
    child.on('exit', (code, signal) => resolvePromise(code ?? (signal ? 1 : 0)));
  });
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

const isSource = () => existsSync(join(selfRoot, 'package.json')) && existsSync(join(selfRoot, 'presets'));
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
  if (isSource()) return (await readJson(join(selfRoot, 'package.json'), {})).version;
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
const hasRootFile = (name) => [name, ...(ALIASES[name] ?? [])].some((file) => existsSync(resolve(root, file)));
const CLAUDE_IMPORT = '@.dev-toolkit/presets/claude/rules.md';

async function syncCommand(argv) {
  const opts = parseArgs(argv, { flags: ['--check', '--init', '--json'] });
  if (opts.check) return syncCheck(opts);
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

  const created = [];
  if (opts.init) {
    for (const [dest, src] of Object.entries(INIT_FILES)) {
      const target = resolve(root, dest);
      if (hasRootFile(dest)) continue;
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, await readFile(join(selfRoot, src)));
      if (dest.startsWith('.husky/')) await chmod(target, 0o755);
      created.push(dest);
    }
  }
  const claudeImport = await hasClaudeImport();
  const result = { version: lock.version, files: rels.length, removed, created, claudeImport };
  if (opts.json) print(result);
  else {
    console.log(`Synced dev-toolkit ${lock.version}: ${rels.length} files, ${removed.length} removed`);
    for (const dest of created) console.log(`  created ${dest}`);
    if (!claudeImport) console.log(`  note: add the line \`${CLAUDE_IMPORT}\` to CLAUDE.md to load the shared agent rules`);
  }
}

async function hasClaudeImport() {
  const text = await readFile(resolve(root, 'CLAUDE.md'), 'utf8').catch(() => '');
  return text.split('\n').some((line) => line.trim() === CLAUDE_IMPORT);
}

async function syncCheck(opts) {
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
  const checks = config.checks.map((name) => ({ name, defined: Boolean(scripts[name]) }));
  const lock = await readLock();
  const sync = { synced: Boolean(lock), version: lock?.version ?? null, modified: [], missing: [], extra: [] };
  const peers = {};
  if (lock) {
    Object.assign(sync, await diffTree(resolve(root, '.dev-toolkit'), lock.files));
    const peerMap = await readJson(resolve(root, '.dev-toolkit/presets/peers.json'), {});
    const installed = new Set(resolvablePeers([...new Set(Object.values(peerMap).flat())]));
    for (const [preset, names] of Object.entries(peerMap)) {
      const absent = names.filter((name) => !installed.has(name));
      if (absent.length) peers[preset] = absent;
    }
  }
  const rootFiles = Object.keys(INIT_FILES).map((name) => ({ name, present: hasRootFile(name) }));
  const drift = sync.modified.length + sync.missing.length + sync.extra.length > 0;
  const ok = !drift;
  const claudeImport = await hasClaudeImport();
  if (opts.json) print({ ok, checks, sync, missingPeers: peers, rootFiles, claudeImport });
  else {
    for (const { name, defined } of checks) console.log(`${defined ? '✓' : '–'} ${name}${defined ? '' : ' (not defined)'}`);
    if (!lock) console.log('– presets: not synced (no .dev-toolkit/lock.json)');
    else {
      console.log(`${drift ? '✗' : '✓'} presets: toolkit ${lock.version}${drift ? ' — drift detected' : ' in sync'}`);
      for (const rel of sync.modified) console.log(`    modified: ${rel}`);
      for (const rel of sync.missing) console.log(`    missing: ${rel}`);
      for (const rel of sync.extra) console.log(`    unmanaged: ${rel}`);
      for (const [preset, names] of Object.entries(peers)) console.log(`– peers for ${preset} not installed: ${names.join(', ')}`);
      for (const { name, present } of rootFiles) if (!present) console.log(`– ${name} not present (dev-toolkit sync --init creates it)`);
      if (!claudeImport) console.log(`– CLAUDE.md does not import ${CLAUDE_IMPORT} (shared agent rules not loaded)`);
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

async function validateCommand(argv) {
  const opts = parseArgs(argv, { flags: ['--dry-run'] });
  const dryRun = Boolean(opts['dry-run']);
  const pkg = await readJson(resolve(root, 'package.json'), {});
  const config = parseConfig(await readJson(resolve(root, 'dev-toolkit.config.json'), {}));
  const scripts = pkg.scripts ?? {};
  const missing = config.checks.filter((name) => !scripts[name]);

  if (missing.length && !config.skipMissing) {
    console.error(`Missing project scripts: ${missing.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  for (const name of config.checks) {
    if (!scripts[name]) { console.log(`Skipping ${name}: script not defined`); continue; }
    if (dryRun) { console.log(`Would run: npm run ${name}`); continue; }
    console.log(`\n▶ ${name}`);
    const code = await runScript(name);
    if (code !== 0) {
      console.error(`✗ ${name} failed (exit code ${code})`);
      process.exitCode = code;
      return;
    }
  }
  if (!dryRun) console.log('\n✓ Validation complete');
}

function usage() {
  console.log(`Usage:
  dev-toolkit validate [--dry-run]
  dev-toolkit commits --from <rev> [--to <rev>] [--trailers-only] [--json]
  dev-toolkit sync [--init] [--json]     (run from a toolkit checkout, in the consumer root)
  dev-toolkit sync --check [--json]      (fails on drift; safe to run in CI)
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
  else if (command === 'commits') await commitsCommand(args);
  else if (command === 'sync') await syncCommand(args);
  else {
    usage();
    console.error(`Unknown command: ${command}`);
    process.exitCode = 2;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
