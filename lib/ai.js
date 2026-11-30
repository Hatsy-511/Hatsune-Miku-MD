import { fork } from 'node:child_process';

// Group proses memastikan browser ikut dihentikan ketika worker macet.
function stopWorker(child) {
  if (process.platform !== 'win32' && child.pid) {
    try { process.kill(-child.pid, 'SIGKILL'); return; } catch {}
  }
  child.kill('SIGKILL');
}

export function createAI({ spawn = fork, stop = stopWorker, timeoutMs = 90000, cooldownMs = 10000, now = Date.now } = {}) {
  let busy = false;
  let nextRequest = 0;
  return async function askAI(prompt) {
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000) throw new Error('input');
    if (busy || now() < nextRequest) throw new Error('busy');
    busy = true;
    try {
      return await new Promise((resolve, reject) => {
        const child = spawn(new URL('./ai-worker.js', import.meta.url), [], {
          detached: process.platform !== 'win32',
          stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
          execArgv: [],
        });
        let settled = false;
        const finish = (error, text) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          stop(child);
          if (error) reject(new Error(error));
          else resolve(text);
        };
        const timer = setTimeout(() => finish('timeout'), timeoutMs);
        child.once('error', () => finish('provider'));
        child.once('exit', () => finish('provider'));
        child.once('message', (result) => {
          if (result?.error) return finish(result.error === 'setup' ? 'setup' : 'provider');
          if (typeof result?.text !== 'string' || !result.text.trim()) return finish('provider');
          finish(null, result.text.slice(0, 12000));
        });
        try {
          child.send({ prompt: prompt.trim() }, (error) => { if (error) finish('provider'); });
        } catch {
          finish('provider');
        }
      });
    } finally {
      busy = false;
      nextRequest = now() + cooldownMs;
    }
  };
}

export const askAI = createAI();
