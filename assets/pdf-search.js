// Use the same folding for page text and queries. Only the page needs offsets
// into PDF.js text items. Never retain their fonts or transformation matrices.
function fold(items, spans) {
  let text = "";
  let space = false;
  let previousHan = false;
  for (const [item, { str, hasEOL }] of items.entries()) {
    if (typeof str !== "string") continue;
    let offset = 0;
    let run;
    for (const glyph of str) {
      const start = offset;
      offset += glyph.length;
      if (glyph === "\u00ad" || glyph === "\u200b") continue;
      if (/\s/u.test(glyph)) {
        space = true;
        continue;
      }
      const value = glyph.normalize("NFKC").toLowerCase();
      const han = /\p{Script=Han}/u.test(value);
      if (space && text && !(previousHan && han)) text += " ";
      previousHan = han;
      space = false;

      // Keep a single span while original and folded UTF-16 offsets advance
      // together. An expanded ligature gets a separate, indivisible span.
      const from = text.length;
      text += value;
      if (!spans) continue;
      const resized = value.length !== glyph.length;
      if (resized || !run || start - run.start !== from - run.from) {
        run = { item, start, end: offset, from, to: text.length };
        spans.push(run);
      } else {
        run.end = offset;
        run.to = text.length;
      }
      if (resized) run = undefined;
    }
    if (hasEOL) space = true;
  }
  return text;
}

export function indexText(items) {
  const spans = [];
  const text = fold(items, spans);
  return { text, spans };
}

export function findMatches({ text, spans }, query, limit = 500) {
  const needle = fold([{ str: query }]);
  if (!needle) return [];
  const matches = [];
  let cursor = 0;
  let pos = 0;
  while (matches.length < limit) {
    const at = text.indexOf(needle, pos);
    if (at === -1) break;
    pos = at + needle.length;
    // Matches are in reading order. Scan the spans only once per query.
    while (cursor < spans.length && spans[cursor].to <= at) cursor++;
    const parts = [];
    for (let i = cursor; i < spans.length && spans[i].from < pos; i++) {
      const { item, start, end, from, to } = spans[i];
      const resized = end - start !== to - from;
      const left = resized ? start : start + Math.max(0, at - from);
      const right = resized ? end : end - Math.max(0, to - pos);
      const last = parts.at(-1);
      if (last?.item === item) last.end = right;
      else parts.push({ item, start: left, end: right });
    }
    matches.push(parts);
  }
  return matches;
}
