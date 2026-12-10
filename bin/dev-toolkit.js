#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const DEFAULT_CHECKS = ['lint', 'format:check', 'typecheck', 'test', 'build'];
const root = process.cwd();
const [command = 'help', ...args] = process.argv.slice(2);

async function readJson(path, fallback) {
  let raw;
  try { raw = await readFile(path, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
  try { return JSON.parse(raw); }
  catch (error) { throw new Error(`Invalid JSON in ${path}: ${error.message}`); }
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

function usage() {
  console.log(`Usage:
  dev-toolkit validate [--dry-run]
  dev-toolkit doctor
  dev-toolkit --help

Reads scripts from the current package.json and optional dev-toolkit.config.json.`);
}

try {
  if (command === '--help' || command === 'help') {
    usage();
  } else if (command === 'doctor') {
    if (args.length) throw new Error(`Unexpected argument: ${args[0]}`);
    const pkg = await readJson(resolve(root, 'package.json'), {});
    const config = parseConfig(await readJson(resolve(root, 'dev-toolkit.config.json'), {}));
    const scripts = pkg.scripts ?? {};
    for (const name of config.checks) {
      console.log(`${scripts[name] ? '✓' : '–'} ${name}${scripts[name] ? '' : ' (not defined)'}`);
    }
  } else if (command === 'validate') {
    const unknown = args.filter((arg) => arg !== '--dry-run');
    if (unknown.length) throw new Error(`Unknown option: ${unknown[0]}`);
    const dryRun = args.includes('--dry-run');
    const pkg = await readJson(resolve(root, 'package.json'), {});
    const config = parseConfig(await readJson(resolve(root, 'dev-toolkit.config.json'), {}));
    const scripts = pkg.scripts ?? {};
    const missing = config.checks.filter((name) => !scripts[name]);

    if (missing.length && !config.skipMissing) {
      console.error(`Missing project scripts: ${missing.join(', ')}`);
      process.exitCode = 1;
    } else {
      for (const name of config.checks) {
        if (!scripts[name]) {
          console.log(`Skipping ${name}: script not defined`);
          continue;
        }
        if (dryRun) {
          console.log(`Would run: npm run ${name}`);
          continue;
        }
        console.log(`\n▶ ${name}`);
        const code = await runScript(name);
        if (code !== 0) {
          console.error(`✗ ${name} failed (exit code ${code})`);
          process.exitCode = code;
          break;
        }
      }
      if (process.exitCode === undefined && !dryRun) console.log('\n✓ Validation complete');
    }
  } else {
    usage();
    console.error(`Unknown command: ${command}`);
    process.exitCode = 2;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
