import { readFileSync, writeFileSync } from 'node:fs';
import { hashFile, lockProblems } from './approval.js';
import { FwError } from './core.js';
import { isPlaceholder, sections } from './docs.js';
import { CSS_FILE, SPECIMEN_FILE, SWIFTUI_FILE, css, specimen, swiftui } from './generate.js';
import { git } from './git.js';
import { recordWrites } from './guard.js';
import { contrastRatio, loadTokens } from './tokens.js';

/**
 * The design system: one per project, locked by a human like a spec, binding on every feature.
 *
 *   <dir>/DESIGN.md     intent, outputs, contrast pairs, forbidden raw values, allowed exceptions
 *   <dir>/tokens.json   the tokens (W3C DTCG), the only source of colors, type, spacing, radius
 *   <dir>/specimen.html every token on one page (generated)
 *   <dir>/lock.json     sha256 of DESIGN.md, tokens.json and every generated file (fw design approve)
 *
 * Code for each target in ## Outputs is generated from tokens.json (fw design build), never written by hand.
 */

/** @typedef {import('./project.js').Project} Project */

/** Targets fw can generate code for: name → { file in the output folder, generator, default forbidden patterns }. */
export const TARGETS = {
  swiftui: {
    file: SWIFTUI_FILE,
    generate: swiftui,
    forbidden: [
      ['**/*.swift', String.raw`\b(?:SwiftUI\.)?Color\(\s*(?:red|hue|white|\.sRGB|\.displayP3|uiColor|cgColor|"|\.)`, 'a raw or system color: use DS.Color'],
      ['**/*.swift', String.raw`\bUIColor\(|\bUIColor\.(?:system|label|secondaryLabel|black|white|red|green|blue|gray)`, 'UIKit colors: use DS.Color'],
      ['**/*.swift', String.raw`\bColor\.(?:red|orange|yellow|green|mint|teal|cyan|blue|indigo|purple|pink|brown|white|gray|black)\b`, 'a system color: use DS.Color'],
      ['**/*.swift', String.raw`\.(?:foregroundStyle|foregroundColor|background|tint|fill|stroke|border|shadow)\(\s*(?:color:\s*)?\.(?:red|orange|yellow|green|mint|teal|cyan|blue|indigo|purple|pink|brown|white|gray|black)\b`, 'a system color: use DS.Color'],
      ['**/*.swift', String.raw`\bFont\.(?:system|custom)\(|\.font\(\s*\.(?:system|custom|largeTitle|title|title2|title3|headline|subheadline|body|callout|footnote|caption|caption2)\b`, 'a raw font: use .typography(DS.Typography.<style>)'],
      ['**/*.swift', String.raw`\.fontWeight\(\s*\.`, 'a raw font weight: use a DS.Typography style'],
      ['**/*.swift', String.raw`\.padding\(\s*(?:\.[A-Za-z]+\s*,\s*)?[0-9.]*[1-9]|\b(?:spacing|cornerRadius|radius):\s*[0-9.]*[1-9]|\.cornerRadius\(\s*[0-9.]*[1-9]`, 'a raw spacing or radius: use DS.Spacing / DS.Radius'],
    ],
  },
  css: {
    file: CSS_FILE,
    generate: css,
    forbidden: [
      ['**/*.{css,scss,sass,less}', String.raw`:[^;{}]*#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(`, 'a raw color: use var(--color-…)'],
      ['**/*.{css,scss,sass,less}', String.raw`\bfont-(?:size|weight|family)\s*:\s*(?!var\(|inherit)`, 'a raw font: use the typography variables'],
      ['**/*.{css,scss,sass,less}', String.raw`\b(?:margin|padding|gap|row-gap|column-gap|border-radius)[a-z-]*\s*:[^;{}]*\b[0-9.]*[1-9][0-9.]*(?:px|rem|em)\b`, 'a raw spacing or radius: use var(--spacing-…) / var(--radius-…)'],
      ['**/*.{js,jsx,ts,tsx,vue,svelte,html}', String.raw`['"\x60]#[0-9a-fA-F]{3,8}['"\x60]|\b(?:rgba?|hsla?)\(\s*\d`, 'a raw color: use the CSS variables'],
      ['**/*.{js,jsx,ts,tsx,vue,svelte,html}', String.raw`\b[a-z][a-z-]*-\[(?:#|\d)`, 'a Tailwind arbitrary value: use a token'],
    ],
  },
};

/**
 * The design system's files, relative to the repository root.
 * @param {string} dir the design system's folder
 * @returns {{ dir: string, doc: string, tokens: string, specimen: string, lock: string }}
 */
export function designPaths(dir) {
  return {
    dir,
    doc: `${dir}/DESIGN.md`,
    tokens: `${dir}/tokens.json`,
    specimen: `${dir}/${SPECIMEN_FILE}`,
    lock: `${dir}/lock.json`,
  };
}

/**
 * DESIGN.md:
 *   ## Intent     what the design is for, in the human's words
 *   ## Outputs    - <target>: `<folder>`            (one per target)
 *   ## Contrast   - `<fg token>` on `<bg token>`: <minimum ratio>
 *   ## Forbidden  - `<glob>` `<regex>`: <why>        (raw values the code must not use)
 *   ## Allowed    - `<glob>`: <why>                  (files the Forbidden list skips; or —)
 * @param {string} text
 * @returns {{
 *   intent: string,
 *   outputs: Array<{ target: string, dir: string }>,
 *   contrast: Array<{ fg: string, bg: string, min: number }>,
 *   forbidden: Array<{ glob: string, files: RegExp, pattern: RegExp, source: string, why: string }>,
 *   allowed: Array<{ glob: string, files: RegExp }>,
 *   errors: string[],
 * }}
 */
export function parseDesign(text) {
  const doc = { intent: '', outputs: [], contrast: [], forbidden: [], allowed: [], errors: [] };
  const found = new Set();
  for (const s of sections(text)) {
    const name = s.heading.trim().toLowerCase();
    found.add(name);
    const items = listItems(s.content);
    if (name === 'intent') doc.intent = s.content.replace(/<!--[\s\S]*?-->/g, '').trim();
    if (name === 'outputs') {
      for (const item of items) {
        const m = /^([a-z]+):\s*`([^`]+)`\s*$/.exec(item);
        if (!m) doc.errors.push(`Outputs: "${item}" is not "<target>: \`<folder>\`"`);
        else if (!TARGETS[m[1]]) doc.errors.push(`Outputs: unknown target ${m[1]}; fw generates ${Object.keys(TARGETS).join(', ')}`);
        else if (isPlaceholder(m[2])) doc.errors.push(`Outputs: the ${m[1]} folder is not filled in`);
        else doc.outputs.push({ target: m[1], dir: m[2].replace(/\/+$/, '') });
      }
    }
    if (name === 'contrast') {
      for (const item of items) {
        const m = /^`([^`]+)`\s+on\s+`([^`]+)`\s*:\s*(\d+(?:\.\d+)?)\s*$/.exec(item);
        if (!m) doc.errors.push(`Contrast: "${item}" is not "\`<fg>\` on \`<bg>\`: <ratio>"`);
        else doc.contrast.push({ fg: m[1], bg: m[2], min: Number(m[3]) });
      }
    }
    if (name === 'forbidden') {
      for (const item of items) {
        const m = /^`([^`]+)`\s+`([^`]+)`\s*(?::\s*(.*))?$/.exec(item);
        if (!m) {
          doc.errors.push(`Forbidden: "${item}" is not "\`<glob>\` \`<regex>\`: <why>"`);
          continue;
        }
        try {
          doc.forbidden.push({ glob: m[1], files: globRegex(m[1]), pattern: new RegExp(m[2]), source: m[2], why: (m[3] || '').trim() });
        } catch (e) {
          doc.errors.push(`Forbidden: \`${m[2]}\` is not a valid regular expression: ${e.message}`);
        }
      }
    }
    if (name === 'allowed') {
      for (const item of items) {
        if (/^(—|-|–|none)$/i.test(item)) continue;
        const m = /^`([^`]+)`\s*(?::\s*(.*))?$/.exec(item);
        if (!m) doc.errors.push(`Allowed: "${item}" is not "\`<glob>\`: <why>"`);
        else if (!m[2]?.trim()) doc.errors.push(`Allowed: \`${m[1]}\` needs a reason`);
        else {
          try {
            doc.allowed.push({ glob: m[1], files: globRegex(m[1]) });
          } catch (e) {
            doc.errors.push(`Allowed: ${e.message}`);
          }
        }
      }
    }
  }
  for (const name of ['intent', 'outputs', 'contrast', 'forbidden']) {
    if (!found.has(name)) doc.errors.push(`no ## ${name[0].toUpperCase()}${name.slice(1)} section`);
  }
  if (found.has('intent') && (isPlaceholder(doc.intent) || /^<[^>]*>$/s.test(doc.intent))) doc.errors.push('Intent is not filled in');
  if (found.has('outputs') && doc.outputs.length === 0 && !doc.errors.some((e) => e.startsWith('Outputs'))) doc.errors.push('Outputs: name at least one target');
  if (found.has('contrast') && doc.contrast.length === 0 && !doc.errors.some((e) => e.startsWith('Contrast'))) {
    doc.errors.push('Contrast: list at least every text color on the surfaces it is used on (4.5 for body text, 3 for large text and icons)');
  }
  if (found.has('forbidden') && doc.forbidden.length === 0 && !doc.errors.some((e) => e.startsWith('Forbidden'))) {
    doc.errors.push('Forbidden: list the raw values the code must not use (fw design init writes the defaults per target)');
  }
  return doc;
}

/** `- ` list items of a section, comments and continuation text dropped. */
function listItems(content) {
  return content
    .replace(/<!--[\s\S]*?-->/g, '')
    .split(/\r?\n/)
    .map((l) => /^\s*[-*]\s+(.*?)\s*$/.exec(l)?.[1])
    .filter(Boolean);
}

/**
 * Default ## Forbidden lines for the given targets, as DESIGN.md writes them.
 * @param {string[]} targets names in TARGETS
 * @returns {string[]}
 */
export function defaultForbidden(targets) {
  return targets.flatMap((t) => TARGETS[t].forbidden.map(([glob, re, why]) => `- \`${glob}\` \`${re}\`: ${why}`));
}

/**
 * Everything about the design system that can be read without scanning code.
 * @param {Project} project
 * @returns {{
 *   paths: ReturnType<typeof designPaths>,
 *   doc: ReturnType<typeof parseDesign>,
 *   tokens: Array<{ path: string, type: string, description?: string, value: { light: any, dark: any } }>,
 *   generated: Map<string, string>,
 *   problems: string[],
 *   buildable: boolean,
 * }} generated: path → the content fw design build writes; buildable: whether there is anything to generate
 */
export function loadDesign(project) {
  const paths = designPaths(project.designDir);
  const problems = [];
  const docText = project.read(paths.doc);
  const tokensText = project.read(paths.tokens);
  if (docText == null) problems.push(`${paths.doc} is missing (fw design init)`);
  if (tokensText == null) problems.push(`${paths.tokens} is missing (fw design init)`);
  const doc = parseDesign(docText ?? '');
  if (docText != null) problems.push(...doc.errors.map((e) => `${paths.doc}: ${e}`));
  const { tokens, errors } = tokensText == null ? { tokens: [], errors: [] } : loadTokens(tokensText);
  problems.push(...errors.map((e) => `${paths.tokens}: ${e}`));

  const generated = new Map();
  if (docText != null && tokensText != null && !errors.length) {
    try {
      for (const { target, dir } of doc.outputs) generated.set(`${dir}/${TARGETS[target].file}`, TARGETS[target].generate(tokens, paths.tokens));
      generated.set(paths.specimen, specimen(tokens, doc.contrast, paths.tokens));
    } catch (e) {
      problems.push(`${paths.tokens}: ${e.message}`);
      generated.clear();
    }
  }
  return { paths, doc, tokens, generated, problems, buildable: generated.size > 0 };
}

/**
 * Contrast pairs below their minimum, in either mode.
 * @param {ReturnType<typeof parseDesign>} doc
 * @param {ReturnType<typeof loadDesign>['tokens']} tokens
 * @returns {string[]}
 */
export function contrastProblems(doc, tokens) {
  const byPath = new Map(tokens.map((t) => [t.path, t]));
  const problems = [];
  for (const c of doc.contrast) {
    const fg = byPath.get(c.fg);
    const bg = byPath.get(c.bg);
    const bad = [[c.fg, fg], [c.bg, bg]].filter(([, t]) => t?.type !== 'color').map(([p]) => p);
    if (bad.length) {
      problems.push(`Contrast: ${bad.join(', ')} is not a color token in tokens.json`);
      continue;
    }
    for (const mode of ['light', 'dark']) {
      const ratio = contrastRatio(fg.value[mode], bg.value[mode], mode);
      if (ratio + 1e-9 < c.min) problems.push(`Contrast: ${c.fg} on ${c.bg} is ${ratio.toFixed(2)}:1 in ${mode} mode, needs ${c.min}:1`);
    }
  }
  return problems;
}

/**
 * Generated files that are missing or differ from what tokens.json gives.
 * @param {Project} project
 * @param {ReturnType<typeof loadDesign>} design
 * @returns {string[]}
 */
export function syncProblems(project, design) {
  return [...design.generated].flatMap(([path, content]) => {
    const now = project.read(path);
    if (now == null) return [`${path} is missing: run fw design build`];
    if (now !== content) return [`${path} does not match ${design.paths.tokens}: run fw design build (never edit it by hand)`];
    return [];
  });
}

/**
 * Lines in the code that use a raw value the Forbidden list names. The design system's own files and ## Allowed are skipped.
 * @param {Project} project
 * @param {ReturnType<typeof loadDesign>} design
 * @returns {string[]} `path:line: text — why`
 */
export function scanCode(project, design) {
  const own = new Set([design.paths.doc, design.paths.tokens, design.paths.lock, ...design.generated.keys()]);
  const exempt = (p) => own.has(p) || p.startsWith(`${design.paths.dir}/`) || design.doc.allowed.some((a) => a.files.test(p));
  const files = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], project.root).split('\0').filter(Boolean);
  const hits = [];
  for (const file of [...new Set(files)].sort()) {
    if (exempt(file)) continue;
    const rules = design.doc.forbidden.filter((r) => r.files.test(file));
    if (!rules.length || !project.exists(file)) continue;
    const buf = readFileSync(project.abs(file));
    if (buf.length > 2_000_000 || buf.includes(0)) continue;
    buf.toString('utf8').split(/\r?\n/).forEach((line, i) => {
      for (const r of rules) {
        if (r.pattern.test(line)) hits.push(`${file}:${i + 1}: ${line.trim().slice(0, 120)} — ${r.why || `matches \`${r.source}\``}`);
      }
    });
  }
  return hits;
}

/**
 * Every problem lint knows, the code scan included.
 * @param {Project} project
 * @param {{ checkLock?: boolean }} [options] checkLock: also the lock (fw design approve leaves it out)
 * @returns {{ design: ReturnType<typeof loadDesign>, problems: string[] }}
 */
export function designLint(project, { checkLock = true } = {}) {
  const design = loadDesign(project);
  const problems = [...design.problems, ...contrastProblems(design.doc, design.tokens)];
  if (design.buildable) problems.push(...syncProblems(project, design));
  const lock = checkLock && readDesignLock(project);
  if (lock) problems.push(...lockProblems(project, lock).map((p) => `design system: ${p}`));
  if (!design.doc.errors.length && design.doc.forbidden.length) problems.push(...scanCode(project, design));
  return { design, problems };
}

/**
 * The design system's state, computed from its files:
 *   no-design    no DESIGN.md yet                              → agent: design skill
 *   draft        not approved                                  → human: fw design approve
 *   lock-broken  a locked file changed or is missing           → restore it, or a human reopens
 *   approved     locked and intact
 * @param {Project} project
 * @returns {{ state: string, reasons: string[] } | null} null when the project has no design system (no "design" in config.json)
 */
export function designState(project) {
  if (!project.designDir) return null;
  const paths = designPaths(project.designDir);
  if (!project.exists(paths.doc)) return { state: 'no-design', reasons: [] };
  const lock = readDesignLock(project);
  if (!lock) return { state: 'draft', reasons: [] };
  const broken = lockProblems(project, lock);
  return broken.length ? { state: 'lock-broken', reasons: broken.map((b) => `design system: ${b}`) } : { state: 'approved', reasons: [] };
}

/** What moves each design system state on, and who does it. */
export const DESIGN_NEXT = {
  'no-design': 'agent: the design skill (fw design init), then the human approves it',
  draft: 'human: read specimen.html, then fw design approve',
  'lock-broken': 'restore the design files (git checkout), or a human runs fw design reopen',
  approved: '—',
};

/**
 * The design system's lock.json. Throws when it is not valid JSON.
 * @param {Project} project
 * @returns {any} null when the design system is not approved
 */
export function readDesignLock(project) {
  const rel = designPaths(project.designDir).lock;
  const text = project.read(rel);
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new FwError(`${rel} is not valid JSON: ${e.message}`);
  }
}

/**
 * Writes the design system's lock.json, as the human's write: DESIGN.md, tokens.json and every generated file.
 * @param {Project} project
 * @param {ReturnType<typeof loadDesign>} design
 * @param {string} approvedBy
 * @returns {string[]} the locked files, repo-relative
 */
export function writeDesignLock(project, design, approvedBy) {
  const files = [design.paths.doc, design.paths.tokens, ...design.generated.keys()].sort();
  const lock = {
    approvedBy,
    approvedAt: new Date().toISOString(),
    files: Object.fromEntries(files.map((f) => [f, hashFile(project, f)])),
  };
  writeFileSync(project.abs(design.paths.lock), `${JSON.stringify(lock, null, 2)}\n`);
  recordWrites(project, [design.paths.lock], 'human');
  return files;
}

/**
 * Every path of the design system an agent must not write: lock.json always, the locked files once approved.
 * @param {Project} project
 * @returns {string[]} repo-relative; empty without a design system
 */
export function designProtectedPaths(project) {
  if (!project.designDir) return [];
  const paths = designPaths(project.designDir);
  try {
    const lock = readDesignLock(project);
    return lock ? [paths.lock, ...Object.keys(lock.files || {})] : [paths.lock];
  } catch {
    return [paths.lock];
  }
}

/**
 * A glob (`**`, `*`, `?`, `{a,b}`) as a regular expression over repo-relative paths. Throws on `{` without `}`.
 * @param {string} glob
 * @returns {RegExp}
 */
export function globRegex(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      const slash = glob[i + 2] === '/';
      re += slash ? '(?:.*/)?' : '.*';
      i += slash ? 2 : 1;
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else if (c === '{') {
      const end = glob.indexOf('}', i);
      if (end === -1) throw new FwError(`glob ${glob}: { without }`);
      re += `(?:${glob.slice(i + 1, end).split(',').map(escape).join('|')})`;
      i = end;
    } else re += escape(c);
  }
  return new RegExp(`^${re}$`);
}

/** The text with every regular expression character escaped. */
function escape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
