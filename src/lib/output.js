/** Console output. stdout for results, stderr for problems. */

export const print = (...lines) => {
  for (const l of lines) process.stdout.write(`${l}\n`);
};

export const warn = (...lines) => {
  for (const l of lines) process.stderr.write(`${l}\n`);
};

export function printJson(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

/** Left-aligned columns. */
export function table(rows) {
  if (rows.length === 0) return [];
  const widths = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
  return rows.map((r) => r.map((c, i) => (i === r.length - 1 ? String(c) : String(c).padEnd(widths[i]))).join('  '));
}

export function bullets(items, indent = '  ') {
  return items.map((i) => `${indent}- ${i}`);
}
