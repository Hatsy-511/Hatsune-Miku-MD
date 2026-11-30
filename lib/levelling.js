export function xpRange(level, multiplier = 100) {
  const current = Math.max(0, Math.floor(Number(level) || 0));
  return { min: current ** 2 * multiplier, max: (current + 1) ** 2 * multiplier };
}

export function levelFromExp(exp, multiplier = 100) {
  return Math.floor(Math.sqrt(Math.max(0, Number(exp) || 0) / Math.max(1, multiplier)));
}

export function roleForLevel(level) {
  if (level >= 50) return 'Maestro';
  if (level >= 20) return 'Expert';
  if (level >= 5) return 'Member';
  return 'Beginner';
}
