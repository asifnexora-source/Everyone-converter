export function toTitleCase(str: string): string {
  return str.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase());
}

export function toSentenceCase(str: string): string {
  return str.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase());
}

export function toCamelCase(str: string): string {
  return str.toLowerCase().replace(/[^a-zA-Z0-9]+(.)/g, (_, chr: string) => chr.toUpperCase());
}

export function toSnakeCase(str: string): string {
  return str
    .trim()
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .replace(/[\s\-]+/g, '_')
    .toLowerCase();
}

export function computeTextStats(input: string) {
  const words = input.trim() ? input.trim().split(/\s+/).length : 0;
  const chars = input.length;
  const charsNoSpaces = input.replace(/\s/g, '').length;
  const rawLines = input === '' ? [] : input.split(/\r\n|\r|\n/);
  const lines = rawLines.length;
  const nonEmptyLines = rawLines.filter((l) => l.trim().length > 0).length;
  const blankLines = Math.max(0, lines - nonEmptyLines);
  const sentences = input.trim() ? input.split(/[.!?।]+/).filter((s) => s.trim().length > 0).length : 0;
  const paragraphs = input.trim() ? input.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length : 0;
  const bytes = new TextEncoder().encode(input).length;
  const readMin = Math.max(0, Math.ceil(words / 200));
  return { words, chars, charsNoSpaces, lines, nonEmptyLines, blankLines, sentences, paragraphs, bytes, readMin };
}

export function reverseGraphemes(text: string): string {
  try {
    const SegmenterCtor = (Intl as unknown as { Segmenter?: new (loc: string, opts: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
    if (SegmenterCtor) {
      const seg = new SegmenterCtor('bn', { granularity: 'grapheme' });
      return Array.from(seg.segment(text), (s) => s.segment).reverse().join('');
    }
  } catch {
    // fallback below
  }
  return Array.from(text).reverse().join('');
}

export function cleanTextContent(input: string, opts: { stripHtml: boolean; normalizeQuotes: boolean; collapseSpaces: boolean; removeZeroWidth: boolean }): string {
  let out = input;
  if (opts.stripHtml) {
    out = htmlToPlainText(out);
  }
  if (opts.removeZeroWidth) {
    out = out.replace(/[\u200B-\u200D\uFEFF]/g, '');
  }
  if (opts.normalizeQuotes) {
    out = out.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-');
  }
  if (opts.collapseSpaces) {
    out = out
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .split('\n')
      .map((l) => l.trim())
      .join('\n')
      .trim();
  }
  return out;
}

export function htmlToPlainText(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  // Remove non-rendered script/style nodes cleanly
  doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
  return (doc.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

export function plainTextToHtml(text: string): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const paras = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return paras.map((p) => `<p>${esc(p).replace(/\n/g, '<br />\n')}</p>`).join('\n');
}

export function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

export function base64ToUtf8(b64: string): string {
  const binStr = atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function textToBinaryBytes(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return Array.from(bytes, (b) => b.toString(2).padStart(8, '0')).join(' ');
}

export function binaryBytesToText(binStr: string): string {
  const tokens = binStr.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return '';
  const bytes = new Uint8Array(
    tokens.map((tok) => {
      if (!/^[01]{1,8}$/.test(tok)) throw new Error(`Invalid binary byte: "${tok}"`);
      return parseInt(tok, 2);
    }),
  );
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function convertToUnicodeFormats(text: string) {
  const cps = Array.from(text).map((ch) => ch.codePointAt(0) || 0);
  return {
    jsEscapes: cps
      .map((cp) => (cp <= 0xffff ? `\\u${cp.toString(16).toUpperCase().padStart(4, '0')}` : `\\u{${cp.toString(16).toUpperCase()}}`))
      .join(''),
    codePoints: cps.map((cp) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`).join(' '),
    htmlEntities: cps.map((cp) => `&#${cp};`).join(''),
  };
}

export function decodeUnicodeEscapes(input: string): string {
  return input
    .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)));
}

export function generateFancyStyles(input: string): Array<{ label: string; value: string }> {
  const mapRanges = (upperBase: number, lowerBase: number, digitBase?: number) =>
    Array.from(input)
      .map((ch) => {
        const c = ch.charCodeAt(0);
        if (c >= 65 && c <= 90) return String.fromCodePoint(upperBase + (c - 65));
        if (c >= 97 && c <= 122) return String.fromCodePoint(lowerBase + (c - 97));
        if (digitBase && c >= 48 && c <= 57) return String.fromCodePoint(digitBase + (c - 48));
        return ch;
      })
      .join('');

  return [
    { label: 'Mathematical Bold', value: mapRanges(0x1d400, 0x1d41a, 0x1d7ce) },
    { label: 'Mathematical Italic', value: mapRanges(0x1d434, 0x1d44e) },
    { label: 'Sans-Serif Bold', value: mapRanges(0x1d5d4, 0x1d5ee, 0x1d7ec) },
    { label: 'Monospace Unicode', value: mapRanges(0x1d670, 0x1d68a, 0x1d7f6) },
    { label: 'Double-Struck', value: mapRanges(0x1d538, 0x1d552, 0x1d7d8) },
    { label: 'Circled Letters', value: mapRanges(0x24b6, 0x24d0) },
    { label: 'Fullwidth Aesthetic', value: mapRanges(0xff21, 0xff41, 0xff10) },
  ];
}

const LOREM_SENTENCES = [
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
  'Integer nec odio praesent libero sed cursus ante dapibus diam.',
  'Sed nisi nulla quis sem at nibh elementum imperdiet.',
  'Duis sagittis ipsum praesent mauris fusce nec tellus sed augue semper porta.',
  'Mauris massa vestibulum lacinia arcu eget nulla.',
  'Class aptent taciti sociosqu ad litora torquent per conubia nostra.',
  'Curabitur sodales ligula in libero sed dignissim lacinia nunc.',
  'Nam nec ante sed lacinia urna non tincidunt mattis.',
];

export function generateLoremIpsum(unit: 'paragraphs' | 'sentences' | 'words', count: number): string {
  const safeCount = Math.max(1, Math.min(50, count));
  if (unit === 'sentences') {
    return Array.from({ length: safeCount }, (_, i) => LOREM_SENTENCES[i % LOREM_SENTENCES.length]).join(' ');
  }
  if (unit === 'words') {
    const allWords = LOREM_SENTENCES.join(' ').replace(/[.,]/g, '').split(' ');
    return Array.from({ length: safeCount }, (_, i) => allWords[i % allWords.length]).join(' ');
  }
  return Array.from({ length: safeCount }, (_, pIdx) => {
    const start = (pIdx * 3) % LOREM_SENTENCES.length;
    return [0, 1, 2, 3].map((k) => LOREM_SENTENCES[(start + k) % LOREM_SENTENCES.length]).join(' ');
  }).join('\n\n');
}

/**
 * Avro-inspired Roman-to-Bangla phonetic transliterator preserving valid Bengali Unicode.
 */
const CONSONANTS: Array<[string, string]> = [
  ['chh', 'ছ'],
  ['ksh', 'ক্ষ'],
  ['kkh', 'ক্ষ'],
  ['kh', 'খ'],
  ['gh', 'ঘ'],
  ['Ng', 'ঙ'],
  ['ch', 'চ'],
  ['jh', 'ঝ'],
  ['NG', 'ঞ'],
  ['Th', 'ঠ'],
  ['Dh', 'ঢ'],
  ['th', 'থ'],
  ['dh', 'ধ'],
  ['ph', 'ফ'],
  ['bh', 'ভ'],
  ['sh', 'শ'],
  ['Rh', 'ঢ়'],
  ['ng', 'ং'],
  ['gy', 'জ্ঞ'],
  ['k', 'ক'],
  ['g', 'গ'],
  ['c', 'চ'],
  ['j', 'জ'],
  ['T', 'ট'],
  ['D', 'ড'],
  ['N', 'ণ'],
  ['t', 'ত'],
  ['d', 'দ'],
  ['n', 'ন'],
  ['p', 'প'],
  ['f', 'ফ'],
  ['b', 'ব'],
  ['v', 'ভ'],
  ['m', 'ম'],
  ['z', 'য'],
  ['r', 'র'],
  ['l', 'ল'],
  ['S', 'ষ'],
  ['s', 'স'],
  ['h', 'হ'],
  ['R', 'ড়'],
  ['y', 'য়'],
];

const VOWELS: Array<[string, string, string]> = [
  ['ou', 'ঔ', 'ৌ'],
  ['oi', 'ঐ', 'ৈ'],
  ['ri', 'ঋ', 'ৃ'],
  ['a', 'আ', 'া'],
  ['i', 'ই', 'ি'],
  ['I', 'ঈ', 'ী'],
  ['u', 'উ', 'ু'],
  ['U', 'ঊ', 'ূ'],
  ['e', 'এ', 'ে'],
  ['O', 'ও', 'ো'],
  ['o', 'অ', ''],
];

export function romanToBanglaPhonetic(input: string): string {
  let out = '';
  let i = 0;
  let prevWasConsonant = false;

  while (i < input.length) {
    // Explicit hasant (virama) with `,,`
    if (input.startsWith(',,', i)) {
      out += '্';
      i += 2;
      prevWasConsonant = false;
      continue;
    }

    // Punctuation & digits
    const ch = input[i];
    if (ch === '.') {
      out += '।';
      i++;
      prevWasConsonant = false;
      continue;
    }
    if (ch === ':') {
      out += 'ঃ';
      i++;
      prevWasConsonant = false;
      continue;
    }
    if (ch === '^') {
      out += 'ঁ';
      i++;
      prevWasConsonant = false;
      continue;
    }
    if (ch >= '0' && ch <= '9') {
      out += String.fromCharCode(0x09e6 + (ch.charCodeAt(0) - 48));
      i++;
      prevWasConsonant = false;
      continue;
    }

    // Check consonant match
    const conMatch = CONSONANTS.find(([rom]) => input.startsWith(rom, i));
    if (conMatch) {
      out += conMatch[1];
      i += conMatch[0].length;
      prevWasConsonant = true;
      continue;
    }

    // Check vowel / kar match
    const vowMatch = VOWELS.find(([rom]) => input.startsWith(rom, i));
    if (vowMatch) {
      out += prevWasConsonant ? vowMatch[2] : vowMatch[1];
      i += vowMatch[0].length;
      prevWasConsonant = false;
      continue;
    }

    // Pass through whitespace / non-Latin characters untouched
    out += ch;
    i++;
    prevWasConsonant = false;
  }

  return out;
}
