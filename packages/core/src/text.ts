// Word-level rules that need no AI: tokenizing, a small lemmatizer, function
// words and question words. Most of the key-word judgment is a lexicon lookup,
// so it runs locally and instantly (see "AI key-word judgment and prompt design").

export interface Token {
  /** Text as written, e.g. "Cups". */
  text: string;
  /** Lowercased text with curly quotes normalized, e.g. "cups". */
  lower: string;
  /** Lower form with a contraction or possessive removed, e.g. "what's" -> "what". */
  base: string;
  isWord: boolean;
}

/** Never highlighted; learned through repetition (rule 4). */
export const FUNCTION_WORDS: ReadonlySet<string> = new Set([
  'a', 'an', 'the', 'this', 'that', 'these', 'those',
  'be', 'is', 'am', 'are', 'was', 'were', 'been', 'being',
  'do', 'does', 'did', 'have', 'has', 'had',
  'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'by', 'about', 'into', 'over', 'under',
  'up', 'down', 'out', 'off', 'and', 'or', 'but', 'so', 'if', 'than', 'then', 'as',
  'i', 'me', 'my', 'mine', 'you', 'your', 'yours', 'he', 'him', 'his', 'she', 'her', 'hers',
  'it', 'its', 'we', 'us', 'our', 'they', 'them', 'their', 'there', 'here',
  'can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must',
  'not', 'no', 'yes', 'please', 'very', 'too', 'also', 'just', 'now', 'some', 'any',
  'all', 'let', 'okay', 'oh', 'well',
]);

/** Fixed question symbols, never treated as new words (rule 6). */
export const QUESTION_WORDS: ReadonlySet<string> = new Set([
  'what', 'where', 'who', 'when', 'why', 'how', 'which', 'whose',
]);

/** Words that start a yes/no question when the ASR text has no question mark. */
const QUESTION_STARTERS: ReadonlySet<string> = new Set([
  'do', 'does', 'did', 'is', 'are', 'am', 'was', 'were', 'can', 'could', 'will', 'would',
  'should', 'have', 'has', 'may',
]);

const CONTRACTIONS: Record<string, string> = {
  "can't": 'can',
  "won't": 'will',
  "don't": 'do',
  "doesn't": 'do',
  "didn't": 'do',
  "isn't": 'is',
  "aren't": 'are',
  "let's": 'let',
};

const IRREGULAR: Record<string, string> = {
  is: 'be', am: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be',
  has: 'have', had: 'have', does: 'do', did: 'do', done: 'do',
  went: 'go', gone: 'go', ate: 'eat', eaten: 'eat', drank: 'drink', drunk: 'drink',
  ran: 'run', wrote: 'write', written: 'write', slept: 'sleep', saw: 'see', seen: 'see',
  bought: 'buy', took: 'take', taken: 'take', made: 'make', came: 'come', got: 'get',
  gotten: 'get', gave: 'give', given: 'give', felt: 'feel', told: 'tell', said: 'say',
  paid: 'pay', sat: 'sit', stood: 'stand', heard: 'hear', brought: 'bring',
  children: 'child', men: 'man', women: 'woman', people: 'person', feet: 'foot',
  teeth: 'tooth', mice: 'mouse', knives: 'knife', leaves: 'leaf',
};

const WORD_RE = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g;

/** Splits a sentence into word and punctuation tokens, keeping everything for display. */
export function tokenize(sentence: string): Token[] {
  const tokens: Token[] = [];
  let last = 0;
  for (const m of sentence.matchAll(WORD_RE)) {
    const start = m.index ?? 0;
    if (start > last) pushPunct(tokens, sentence.slice(last, start));
    const text = m[0];
    const lower = text.toLowerCase().replace(/’/g, "'");
    tokens.push({ text, lower, base: stripContraction(lower), isWord: true });
    last = start + text.length;
  }
  if (last < sentence.length) pushPunct(tokens, sentence.slice(last));
  return tokens;
}

function pushPunct(tokens: Token[], chunk: string) {
  const trimmed = chunk.trim();
  if (!trimmed) return;
  tokens.push({ text: trimmed, lower: trimmed, base: trimmed, isWord: false });
}

function stripContraction(lower: string): string {
  const fixed = CONTRACTIONS[lower];
  if (fixed) return fixed;
  const m = lower.match(/^(.+?)(?:'s|'re|'m|'ll|'ve|'d|n't)$/);
  return m?.[1] ?? lower;
}

/** Possible dictionary forms of a word, most literal first. */
export function lemmaCandidates(word: string): string[] {
  const w = word.toLowerCase();
  const out: string[] = [w];
  const add = (c: string) => {
    if (c.length >= 2 && !out.includes(c)) out.push(c);
  };
  const irregular = IRREGULAR[w];
  if (irregular) add(irregular);
  if (w.endsWith('ies') && w.length > 4) add(w.slice(0, -3) + 'y');
  if (w.endsWith('es') && w.length > 3) add(w.slice(0, -2));
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 2) add(w.slice(0, -1));
  if (w.endsWith('ing') && w.length > 5) {
    const stem = w.slice(0, -3);
    add(stem);
    add(stem + 'e');
    if (isDoubled(stem)) add(stem.slice(0, -1));
  }
  if (w.endsWith('ied') && w.length > 4) add(w.slice(0, -3) + 'y');
  if (w.endsWith('ed') && w.length > 4) {
    const stem = w.slice(0, -2);
    add(stem);
    add(w.slice(0, -1));
    if (isDoubled(stem)) add(stem.slice(0, -1));
  }
  return out;
}

function isDoubled(stem: string): boolean {
  const n = stem.length;
  return n >= 3 && stem[n - 1] === stem[n - 2] && !'aeiou'.includes(stem[n - 1] ?? '');
}

/**
 * Picks the first candidate the caller knows (content pack or lexicon).
 * Falls back to an irregular form, then to the word itself.
 */
export function lemmatize(word: string, known: (lemma: string) => boolean): string {
  const candidates = lemmaCandidates(word);
  for (const c of candidates) if (known(c)) return c;
  return IRREGULAR[word.toLowerCase()] ?? word.toLowerCase();
}

export function isFunctionWord(base: string): boolean {
  return FUNCTION_WORDS.has(base);
}

export function isQuestionWord(base: string): boolean {
  return QUESTION_WORDS.has(base);
}

/** ASR output often has no "?", so the first word also counts. */
export function isQuestion(sentence: string, tokens: Token[] = tokenize(sentence)): boolean {
  if (sentence.trim().endsWith('?')) return true;
  const first = tokens.find((t) => t.isWord);
  if (!first) return false;
  return QUESTION_WORDS.has(first.base) || QUESTION_STARTERS.has(first.lower);
}
