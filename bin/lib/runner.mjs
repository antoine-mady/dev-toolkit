// Runs npm scripts, one after the other or several at a time.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';

/** The npm that started the toolkit when there is one, else the one on the PATH. */
function npmCommand() {
  const npm = process.env.npm_execpath;
  return npm && /npm-cli\.[cm]?js$/.test(npm) ? [process.execPath, [npm]] : ['npm', []];
}

/** Resolves to `{ code, output, seconds }`. The output is empty when it goes straight to the terminal. */
export function runNpmScript(args, { cwd, capture = false }) {
  const [command, prefix] = npmCommand();
  const started = Date.now();
  return new Promise((resolvePromise) => {
    let output = '';
    const finish = (code) => resolvePromise({ code, output, seconds: ((Date.now() - started) / 1000).toFixed(1) });
    const child = spawn(command, [...prefix, 'run', ...args], {
      cwd,
      stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      shell: command === 'npm' && process.platform === 'win32',
      // A captured script no longer sees a terminal: keep its colours when there is one behind us.
      env: capture && process.stdout.isTTY ? { FORCE_COLOR: '1', ...process.env } : process.env,
    });
    child.stdout?.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
    child.stderr?.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
    child.on('error', (error) => {
      output += `Unable to run npm: ${error.message}\n`;
      if (!capture) console.error(output);
      finish(1);
    });
    child.on('close', (code) => finish(code ?? 1));
  });
}

/**
 * Runs `tasks` (`{ name, args, needs? }`), as many at a time as the machine has cores. A task starts once those it
 * needs have succeeded, and is skipped when one of them failed. The others all run, so that one failure does not hide
 * the next. Each output is printed in one block, never interleaved.
 */
export async function runTogether(tasks, { cwd, limit = availableParallelism() }) {
  const results = new Map();
  const running = new Map();
  const waiting = [...tasks];
  const start = (task) => {
    const run = runNpmScript(task.args, { cwd, capture: true }).then((result) => {
      results.set(task.name, result);
      running.delete(task.name);
      console.log(`\n${result.code === 0 ? '✓' : '✗'} ${task.name} (${result.seconds}s)`);
      process.stdout.write(result.output);
    });
    running.set(task.name, run);
  };
  while (waiting.length || running.size) {
    for (const task of [...waiting]) {
      const needs = task.needs ?? [];
      const failed = needs.find((name) => results.has(name) && results.get(name).code !== 0);
      if (failed) {
        waiting.splice(waiting.indexOf(task), 1);
        results.set(task.name, { code: 1, skipped: true });
        console.log(`\n– ${task.name}: skipped, ${failed} did not succeed`);
      } else if (running.size < limit && needs.every((name) => results.has(name))) {
        waiting.splice(waiting.indexOf(task), 1);
        start(task);
      }
    }
    if (running.size) await Promise.race(running.values());
  }
  return tasks.map(({ name }) => ({ name, ...results.get(name) }));
}
