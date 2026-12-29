// The tool's model, pinned: an open, small instruct model in ONNX form. It is
// fetched at run time from its own host (Hugging Face, CORS enabled) after the
// visitor's first press, never shipped with the site, and this revision hash
// pins the exact files, so a change upstream never reaches a visitor unseen.
export const MODEL = {
  repo: "onnx-community/Qwen2.5-0.5B-Instruct",
  revision: "22942cb7d7ba4cc81bb4673549ca4d4614469b5e",
  dtype: "q4" as const,
  /** The download a first run makes, as the page tells it before the press. */
  sizeNote: "about 800 MB",
};

/** The largest paragraph the free tool rewrites. */
export const MAX_WORDS = 500;

/** The tones the visitor chooses between; the first is the default. */
export const TONES = ["academic", "formal", "concise"] as const;
export type Tone = (typeof TONES)[number];

const TONE_RULES: Record<Tone, string> = {
  academic:
    "Rewrite the sentence in an academic tone: precise, impersonal where natural, formal vocabulary, no contractions, no slang, no 'I think' or 'in my opinion'.",
  formal:
    "Rewrite the sentence in a formal register: polite, complete and businesslike, no contractions, no casual phrases.",
  concise:
    "Rewrite the sentence in the fewest clear words: cut fillers such as 'in my opinion', 'really', 'quite', 'that', repeat nothing, keep every fact.",
};

/** The system prompt for one tone. */
export function systemPrompt(tone: Tone): string {
  return [
    "You reword one sentence from a student's essay.",
    TONE_RULES[tone],
    "Keep the meaning, the facts, the tense and every name and number exactly.",
    "Use different words and, where it helps, a different sentence structure.",
    "Output only the rewritten sentence, with no quotes, no explanation and no list.",
  ].join(" ");
}

const ABBREVIATIONS = new Set(["mr", "mrs", "ms", "dr", "prof", "st", "vs", "etc", "e.g", "i.e", "fig", "no", "inc", "ltd", "u"]);
const INITIAL = /^[A-Z]$/;

/** Split prose into sentences, keeping end punctuation. Abbreviations and initials do not end a sentence. */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== "." && ch !== "!" && ch !== "?") continue;
    // Inside a word, an address or a number: "www.gutenberg.org", "3.5".
    if (ch === "." && /[0-9a-zA-Z/\\-]/.test(text[i + 1] ?? "")) continue;
    // A decimal point or an ellipsis in the middle of a number/word.
    if (ch === "." && /[0-9]/.test(text[i - 1] ?? "") && /[0-9]/.test(text[i + 1] ?? "")) continue;
    let end = i + 1;
    while (text[end] === ch) end++; // "!!", "..."
    // Closing quotes and brackets belong to the sentence.
    while (/[)\]"'”’]/.test(text[end] ?? "")) end++;
    const before = text.slice(start, i).trim();
    const lastWord = (before.match(/[A-Za-z.]+$/) ?? [""])[0].toLowerCase().replace(/\.$/, "");
    const isAbbreviation = ch === "." && (ABBREVIATIONS.has(lastWord) || (INITIAL.test(lastWord) && before.length >= 2));
    if (isAbbreviation) continue;
    const sentence = text.slice(start, end).trim();
    if (sentence) out.push(sentence);
    start = end;
  }
  const rest = text.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

/** Count words the way a visitor does: runs of letters, digits, apostrophes and dashes. */
export function countWords(text: string): number {
  const matches = text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu);
  return matches ? matches.length : 0;
}

/** Tokens for the diff: words kept whole, punctuation and spaces each a token. */
const tokenize = (sentence: string): string[] => (sentence.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]+|\s+/gu) ?? []);

/** The lowercase words of the rewrite that do not occur in the original. */
export function changedWords(original: string, rewrite: string): Set<string> {
  const before = new Set(original.toLowerCase().match(/[\p{L}\p{N}’']+/gu) ?? []);
  const words = rewrite.toLowerCase().match(/[\p{L}\p{N}’']+/gu) ?? [];
  return new Set(words.filter((word) => !before.has(word)));
}

export type Segment = { text: string; changed: boolean };

/**
 * Mark the words of `rewrite` that are new against `original`: a word-level
 * diff (longest common subsequence on lower-cased tokens), so a word that
 * moved, was replaced or was added is flagged and a kept word is not.
 */
export function changedSegments(original: string, rewrite: string): Segment[] {
  const a = tokenize(original).map((token) => token.toLowerCase());
  const b = tokenize(rewrite);
  const n = a.length;
  const m = b.length;
  if (!m) return [];
  if (!n) return [{ text: rewrite, changed: true }];
  if (n * m > 250000) return b.map((text) => ({ text, changed: !a.includes(text.toLowerCase()) }));
  // LCS lengths, from the end.
  const width = m + 1;
  const table = new Uint16Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i * width + j] = a[i] === b[j].toLowerCase() ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  const segments: Segment[] = [];
  let i = 0;
  let j = 0;
  const push = (text: string, changed: boolean) => {
    if (!text) return;
    const last = segments[segments.length - 1];
    if (last && last.changed === changed && !/\s/.test(text) && !/\s/.test(last.text.slice(-1))) last.text += text;
    else segments.push({ text, changed });
  };
  while (i < n && j < m) {
    if (a[i] === b[j].toLowerCase()) { push(b[j], false); i++; j++; }
    else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
    else { push(b[j], true); j++; }
  }
  while (j < m) push(b[j++], true);
  return segments;
}
