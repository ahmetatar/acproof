/** Small, strict Markdown helpers for the workflow's own file formats. */

/** Splits `---` frontmatter (flat `key: value` lines) from the body. */
export function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { data: {}, body: text };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*):\s*(.*?)\s*(?:#.*)?$/.exec(line);
    if (kv) data[kv[1]] = kv[2];
  }
  return { data, body: text.slice(m[0].length) };
}

/** Level-2 sections: [{ heading, content }] in file order. Text before the first `## ` is dropped. */
export function sections(body) {
  const out = [];
  let current = null;
  let fence = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const h = !fence && /^##\s+(.+?)\s*$/.exec(line);
    if (h) {
      current = { heading: h[1], content: [] };
      out.push(current);
    } else if (current) {
      current.content.push(line);
    }
  }
  return out.map((s) => ({ heading: s.heading, content: s.content.join('\n') }));
}

/**
 * The value of a `- Name: value` list field (also `- **Name:** value`), or null.
 * Surrounding backticks are removed.
 */
export function field(content, name) {
  const re = new RegExp(`^\\s*[-*]\\s+(?:\\*\\*)?${escape(name)}:?(?:\\*\\*)?:?\\s*(.*?)\\s*$`, 'im');
  const m = re.exec(content);
  return m ? unquote(m[1]) : null;
}

/** Comma-separated list value; "—", "-" and "none" mean empty. */
export function listValue(value) {
  if (value == null) return [];
  const v = value.trim();
  if (!v || /^(—|-|–|none)$/i.test(v)) return [];
  return v.split(',').map((s) => unquote(s.trim())).filter(Boolean);
}

/** True for template text that was never filled in, such as `<Short title>`. */
export function isPlaceholder(value) {
  return value == null || value.trim() === '' || /^<[^>]*>$/.test(value.trim());
}

function unquote(s) {
  return s.replace(/^`(.*)`$/, '$1');
}

function escape(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
