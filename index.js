import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import config from './config.js';
import { log } from './lib/print.js';

export const mainModuleURL = new URL('./main.js', import.meta.url);

export function restartDelay(attempt) {
  return Math.min(30000, 3000 * 2 ** Math.min(Math.max(0, attempt), 4));
}

export function launch() {
  log.info('sys', 'Memulai launcher.');
  let child;
  let timer;
  let stableTimer;
  let killTimer;
  let stopping = false;
  let reset = false;
  let attempts = 0;

  function start() {
    reset = false;
    child = fork(fileURLToPath(mainModuleURL), process.argv.slice(2), {
      stdio: ['inherit', 'inherit', 'inherit', 'ipc'],
    });
    child.on('message', (message) => {
      if (message === 'reset' && !stopping && !reset) {
        reset = true;
        child.kill('SIGTERM');
        killTimer = setTimeout(() => child.kill('SIGKILL'), 5000);
      }
      if (message === 'ready') {
        clearTimeout(stableTimer);
        stableTimer = setTimeout(() => {
          attempts = 0;
        }, 60000);
      }
    });
    child.on('error', (error) => log.error('sys', `Launcher gagal membuat proses: ${error.message}`, error));
    child.once('exit', (code, signal) => {
      clearTimeout(stableTimer);
      clearTimeout(killTimer);
      if (stopping || (!reset && (code === 0 || code === 78))) {
        process.exitCode = stopping ? 0 : code;
        return;
      }
      const wait = restartDelay(attempts++);
      log.warn('sys', `Proses berhenti (${signal || code}); mulai ulang dalam ${wait / 1000} detik.`);
      timer = setTimeout(start, wait);
    });
  }

  function stop() {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    clearTimeout(stableTimer);
    child?.kill('SIGTERM');
    if (child && child.exitCode === null) killTimer = setTimeout(() => child.kill('SIGKILL'), 5000);
  }

  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  start();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  launch();
}
