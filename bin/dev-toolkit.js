#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const defaults = ['lint', 'format:check', 'typecheck', 'test', 'build'];
const root = process.cwd();
const command = process.argv[2] ?? 'help';

async function readJson(path, fallback = {}) {
  try { return JSON.parse(await readFile(path, 'utf8')); }
  catch { return fallback; }
}

const pkg = await readJson(resolve(root, 'package.json'));
const config = await readJson(resolve(root, 'dev-toolkit.config.json'));
const scripts = pkg.scripts ?? {};

function runScript(name) {
  return new Promise((resolvePromise) => {
    const child = spawn('npm', ['run', name], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
    child.on('error', (error) => { console.error(`Unable to run ${name}: ${error.message}`); resolvePromise(1); });
    child.on('exit', (code) => resolvePromise(code ?? 1));
  });
}

if (command === 'doctor') {
  for (const name of config.checks ?? defaults) console.log(`${scripts[name] ? '✓' : '–'} ${name}${scripts[name] ? '' : ' (not defined)'}`);
  process.exit(0);
}

if (command === 'validate') {
  const checks = config.checks ?? defaults;
  const missing = checks.filter((name) => !scripts[name]);
  if (missing.length && config.skipMissing === false) {
    console.error(`Missing project scripts: ${missing.join(', ')}`);
    process.exit(1);
  }
  for (const name of checks) {
    if (!scripts[name]) { console.log(`Skipping ${name}: script not defined`); continue; }
    console.log(`\n▶ ${name}`);
    const code = await runScript(name);
    if (code !== 0) { console.error(`✗ ${name} failed`); process.exit(code); }
  }
  console.log('\n✓ Validation complete');
  process.exit(0);
}

console.log('Usage: dev-toolkit <validate|doctor>');
process.exit(command === 'help' ? 0 : 2);
