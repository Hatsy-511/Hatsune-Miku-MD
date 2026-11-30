import test from 'node:test';
import assert from 'node:assert/strict';
import { stripVTControlCharacters } from 'node:util';

test('kotak pairing tetap sejajar di terminal berwarna, polos, dan NO_COLOR', async () => {
  const originalTTY = process.stdout.isTTY;
  const originalWrite = process.stdout.write;
  const originalNoColor = process.env.NO_COLOR;
  try {
    for (const mode of ['color', 'plain', 'no-color']) {
      process.stdout.isTTY = mode !== 'plain';
      delete process.env.NO_COLOR;
      if (mode === 'no-color') process.env.NO_COLOR = '1';
      const { createLog } = await import(`../print.js?test=${mode}`);
      let output = '';
      process.stdout.write = (chunk) => { output += chunk; return true; };
      try {
        createLog().pairing('ABCD-1234');
      } finally {
        process.stdout.write = originalWrite;
      }
      const plain = stripVTControlCharacters(output);
      assert.equal(plain, '┌──────────────┐\n│ Pairing code │\n│ ABCD-1234    │\n└──────────────┘\n');
      if (mode !== 'color') assert.equal(output, plain);
    }
  } finally {
    process.stdout.isTTY = originalTTY;
    process.stdout.write = originalWrite;
    if (originalNoColor === undefined) delete process.env.NO_COLOR;
    else process.env.NO_COLOR = originalNoColor;
  }
});
