import { readFileSync } from 'node:fs';

const TEMPLATES = new URL('../../templates/', import.meta.url);

/** A template from the plugin's templates/ folder, with every {{name}} replaced. */
export function renderTemplate(name, vars = {}) {
  const text = readFileSync(new URL(name, TEMPLATES), 'utf8');
  return text.replace(/\{\{(\w+)\}\}/g, (m, key) => (key in vars ? String(vars[key]) : m));
}
