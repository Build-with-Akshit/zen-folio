const COMBINING_OR_FORMAT_RE = /^[\p{Mn}\p{Me}\p{Cf}]$/u;
const EXTENDED_PICTOGRAPHIC_RE = /\p{Extended_Pictographic}/u;
const GRAPHEME_SEGMENTER =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  if (GRAPHEME_SEGMENTER) {
    return Array.from(GRAPHEME_SEGMENTER.segment(text), (seg) => seg.segment);
  }
  return Array.from(text);
}

function isEastAsianWide(cp: number): boolean {
  return (
    cp >= 0x1100 &&
    (cp <= 0x115f ||
      cp === 0x2329 ||
      cp === 0x232a ||
      (cp >= 0x2e80 && cp <= 0x303e) ||
      (cp >= 0x3040 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xfe10 && cp <= 0xfe19) ||
      (cp >= 0xfe30 && cp <= 0xfe6f) ||
      (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) ||
      cp >= 0x1f000)
  );
}

function isEmojiWideCodePoint(cp: number): boolean {
  return (
    cp === 0x231a ||
    cp === 0x231b ||
    (cp >= 0x23e9 && cp <= 0x23ec) ||
    cp === 0x23f0 ||
    cp === 0x23f3 ||
    (cp >= 0x25fd && cp <= 0x25fe) ||
    (cp >= 0x2614 && cp <= 0x2615) ||
    (cp >= 0x2648 && cp <= 0x2653) ||
    cp === 0x267f ||
    cp === 0x2693 ||
    cp === 0x26a1 ||
    (cp >= 0x26aa && cp <= 0x26ab) ||
    (cp >= 0x26bd && cp <= 0x26be) ||
    (cp >= 0x26c4 && cp <= 0x26c5) ||
    cp === 0x26ce ||
    cp === 0x26d4 ||
    cp === 0x26ea ||
    (cp >= 0x26f2 && cp <= 0x26f3) ||
    cp === 0x26f5 ||
    cp === 0x26fa ||
    cp === 0x26fd ||
    cp === 0x2705 ||
    (cp >= 0x270a && cp <= 0x270b) ||
    cp === 0x2728 ||
    cp === 0x274c ||
    cp === 0x274e ||
    (cp >= 0x2753 && cp <= 0x2755) ||
    cp === 0x2757 ||
    (cp >= 0x2795 && cp <= 0x2797) ||
    cp === 0x27b0 ||
    cp === 0x27bf ||
    (cp >= 0x2b1b && cp <= 0x2b1c) ||
    cp === 0x2b50 ||
    cp === 0x2b55
  );
}

export function graphemeWidth(grapheme: string): number {
  if (!grapheme) return 0;

  if ((grapheme.includes('\ufe0f') || grapheme.includes('\u200d')) && EXTENDED_PICTOGRAPHIC_RE.test(grapheme)) {
    return 2;
  }

  let width = 0;
  for (const ch of grapheme) {
    const cp = ch.codePointAt(0);
    if (cp === undefined) continue;
    if (cp < 0x20 || (cp >= 0x7f && cp <= 0x9f)) continue;
    if (COMBINING_OR_FORMAT_RE.test(ch)) continue;
    if (isEastAsianWide(cp) || isEmojiWideCodePoint(cp)) {
      width += 2;
    } else {
      width += 1;
    }
  }
  return width;
}

export function displayWidth(text: string): number {
  if (!text) return 0;
  let total = 0;
  for (const g of splitGraphemes(text)) {
    total += graphemeWidth(g);
  }
  return total;
}

export function padEndDisplay(text: string, targetWidth: number): string {
  const pad = Math.max(0, targetWidth - displayWidth(text));
  return pad > 0 ? text + ' '.repeat(pad) : text;
}

function breakLongWord(word: string, firstMax: number, nextMax: number): string[] {
  const chunks: string[] = [];
  let current = '';
  let currentWidth = 0;
  let limit = Math.max(1, firstMax);

  for (const g of splitGraphemes(word)) {
    const gw = graphemeWidth(g);
    if (current.length > 0 && currentWidth + gw > limit) {
      chunks.push(current);
      current = g;
      currentWidth = gw;
      limit = Math.max(1, nextMax);
    } else {
      current += g;
      currentWidth += gw;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.length > 0 ? chunks : [''];
}

export function wrapTextLines(
  text: string,
  firstLineWidth: number,
  nextLineWidth = firstLineWidth
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [''];

  const firstMax = Math.max(1, firstLineWidth);
  const nextMax = Math.max(1, nextLineWidth);
  const words = clean.split(' ');
  const lines: string[] = [];

  let current = '';
  let currentWidth = 0;
  const activeMax = () => (lines.length === 0 ? firstMax : nextMax);

  for (const word of words) {
    const wordW = displayWidth(word);
    const limit = activeMax();

    if (current.length === 0) {
      if (wordW <= limit) {
        current = word;
        currentWidth = wordW;
      } else {
        const pieces = breakLongWord(word, limit, nextMax);
        for (let i = 0; i < pieces.length - 1; i++) {
          lines.push(pieces[i]!);
        }
        current = pieces[pieces.length - 1] ?? '';
        currentWidth = displayWidth(current);
      }
      continue;
    }

    if (currentWidth + 1 + wordW <= limit) {
      current += ' ' + word;
      currentWidth += 1 + wordW;
      continue;
    }

    lines.push(current);
    const nextLimit = activeMax();
    if (wordW <= nextLimit) {
      current = word;
      currentWidth = wordW;
    } else {
      const pieces = breakLongWord(word, nextLimit, nextMax);
      for (let i = 0; i < pieces.length - 1; i++) {
        lines.push(pieces[i]!);
      }
      current = pieces[pieces.length - 1] ?? '';
      currentWidth = displayWidth(current);
    }
  }

  if (current.length > 0 || lines.length === 0) {
    lines.push(current);
  }

  return lines;
}
