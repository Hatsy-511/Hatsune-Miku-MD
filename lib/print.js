import config from '../config.js';

let color;
try {
  const { Chalk } = await import('chalk');
  color = new Chalk({ level: process.stdout.isTTY && !('NO_COLOR' in process.env) ? 1 : 0 });
} catch (error) {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  const plain = (value) => String(value);
  plain.bold = plain;
  color = Object.fromEntries(['gray', 'cyan', 'green', 'yellow', 'red'].map((name) => [name, plain]));
}

function singleLine(value) {
  return String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}

function timestamp(timezone) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone || 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(new Date());
}

export function createLog(settings = config) {
  function write(level, tag, message, error) {
    const palette = {
      INFO: color.cyan,
      OK: color.green,
      WARN: color.yellow,
      ERROR: color.red,
      MSG: (value) => value,
    };
    const time = color.gray(timestamp(settings.timezone));
    const levelText = palette[level](level.padEnd(5));
    const tagText = color.gray(singleLine(tag).slice(0, 8).padEnd(8));
    process.stdout.write(`${time}  ${levelText} ${tagText} ${singleLine(message)}\n`);
    if (error?.stack && settings.debug) {
      for (const line of String(error.stack).split(/\r?\n/)) process.stdout.write(`${color.gray(`  ${line}`)}\n`);
    }
  }
  return {
    info: (tag, message) => write('INFO', tag, message),
    ok: (tag, message) => write('OK', tag, message),
    warn: (tag, message, error) => write('WARN', tag, message, error),
    error: (tag, message, error) => write('ERROR', tag, message, error),
    msg: (tag, message) => write('MSG', tag, message),
    pairing(code) {
      const label = 'Pairing code';
      const width = Math.max(label.length, String(code).length) + 2;
      const border = `┌${'─'.repeat(width)}┐`;
      const row = (value, style = (text) => text) => `│ ${style(value)}${' '.repeat(width - value.length - 2)} │`;
      process.stdout.write(`${border}\n${row(label)}\n${row(String(code), color.cyan.bold)}\n└${'─'.repeat(width)}┘\n`);
    },
  };
}

export const log = createLog();

export function printMessage(message, logger = log, { groupName = '' } = {}) {
  let text = Array.from(message.text || '');
  if (text.length > 60) text = [...text.slice(0, 59), '…'];
  const sender = String(message.sender || '').split('@')[0].split(':')[0] || 'unknown';
  const place = message.isGroup ? `${singleLine(groupName) || 'grup'} · ` : '';
  const output = `${place}${sender} › ${text.join('')}`;
  if (logger.msg) logger.msg(message.isGroup ? 'grup' : 'pribadi', output);
  else logger.info?.('msg', output);
}
