const decode = value => value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (all, entity) => {
  if (entity[0] !== '#') return ({ amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: '\u00a0' })[entity.toLowerCase()];
  const n = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '\ufffd';
});

const RAW_TEXT_TAGS = new Set(['script', 'style', 'textarea', 'title']);
const QUIET_CONTAINER_TAGS = new Set(['template', 'noscript', 'code', 'pre']);
export const anchorExempt = fragment => fragment === 'top' || fragment.startsWith(':~:') || fragment.includes('=');

// A bounded HTML start-tag scanner: quoted '>' is legal, comments and raw-text or quiet
// container elements cannot manufacture tags. Script bodies retain their literal JSON.
export function scanHTML(html) {
  const tags = [];
  const pattern = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\/?([a-z][\w:-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let match;
  while ((match = pattern.exec(html))) {
    if (!match[1] || match[0][1] === '/') continue;
    const name = match[1].toLowerCase(), attrs = Object.create(null);
    for (const attr of match[2].matchAll(/([^\s=/'"<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const key = attr[1].toLowerCase();
      if (!Object.hasOwn(attrs, key)) attrs[key] = decode(attr[2] ?? attr[3] ?? attr[4] ?? '');
    }
    let body = '';
    if (RAW_TEXT_TAGS.has(name)) {
      const closing = new RegExp(`</${name}\\s*>`, 'gi'); closing.lastIndex = pattern.lastIndex;
      const end = closing.exec(html);
      body = html.slice(pattern.lastIndex, end?.index ?? html.length);
      pattern.lastIndex = end ? closing.lastIndex : html.length;
    } else if (QUIET_CONTAINER_TAGS.has(name) && !/\/\s*$/.test(match[2])) {
      const boundary = new RegExp(`<(\\/?)${name}\\b((?:[^>"']|"[^"]*"|'[^']*')*)>`, 'gi');
      boundary.lastIndex = pattern.lastIndex;
      let depth = 1, next;
      while ((next = boundary.exec(html))) {
        if (next[1]) depth -= 1;
        else if (!/\/\s*$/.test(next[2])) depth += 1;
        if (depth === 0) break;
      }
      pattern.lastIndex = next ? boundary.lastIndex : html.length;
    }
    tags.push({ name, attrs, body });
  }
  return tags;
}

