// Conservative clean-up of Vietnamese dictation. Deterministic: no model, nothing leaves
// the server. It only deletes, never rewrites or adds words, and when unsure it keeps
// the words, because a tidy sentence with a changed meaning is a failure.
//
// Layers: split into words and the punctuation between them -> find candidates ->
// decide for each (remove, or keep with a warning) -> repair punctuation.

export type CleanupWarning = 'possible_self_correction';

export interface CleanupEdit {
  kind: 'hesitation' | 'repetition';
  /** Exactly what was taken out of the raw transcript. */
  removed: string;
  /** Position of `removed` in the raw transcript. */
  start: number;
  end: number;
}

export interface Cleanup {
  rawTranscript: string;
  cleanedTranscript: string;
  edits: CleanupEdit[];
  warnings: CleanupWarning[];
}

interface Word {
  text: string;
  low: string;
  start: number;
  /** Punctuation and spaces up to the next word. */
  tail: string;
}

/** Sounds with no meaning of their own, wherever they stand. Not "um": that is also a unit. */
const HESITATION = /^(ừm+|ờm+|ưm+|hừm+|uhm+|ờờ+)$/;
/**
 * Also real words or particles ("rồi à?", "ba ngày à bốn ngày"), so removed only when
 * punctuation sets them apart. "ừ" is an answer and is never touched.
 */
const OPENING_ONLY = new Set(['à']);
const ISOLATED = new Set(['ờ', 'ơ']);

const NUMBER = new Set(
  'một mốt hai ba bốn tư năm lăm sáu bảy tám chín mười mươi chục trăm nghìn ngàn nửa rưỡi'.split(
    ' ',
  ),
);
const SIDE = new Set(['trái', 'phải']);
/** Said when taking something back. The words stay; the reader is asked to check. */
const CORRECTION = /(ý (tôi|em|anh|chị|mình) là|à không|à nhầm|nói nhầm|nói lại|đính chính)/i;

const isNumber = (word: Word) => NUMBER.has(word.low) || /\d/.test(word.low);
const endsSentence = (tail: string) => /[.?!](?!\.)/.test(tail.replace(/\.{2,}|…/g, ''));
/** A comma or a trailing-off: the speaker broke off here. */
const breaks = (tail: string) => /^\s*(,|\.{2,}|…)[\s,.…]*$/.test(tail);
const trailsOff = (tail: string) => /\.{2,}|…/.test(tail);

function split(text: string): { lead: string; words: Word[] } {
  const found = [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:[.,/:%-][\p{N}]+)*%?/gu)];
  const words = found.map((match, i) => {
    const end = match.index + match[0].length;
    return {
      text: match[0],
      low: match[0].toLocaleLowerCase('vi'),
      start: match.index,
      tail: text.slice(end, found[i + 1]?.index ?? text.length),
    };
  });
  return { lead: text.slice(0, found[0]?.index ?? text.length), words };
}

/** Up to four words on one side of a gap, without crossing into another sentence. */
function around(words: Word[], from: number, step: 1 | -1): Word[] {
  const out: Word[] = [];
  for (let i = from; i >= 0 && i < words.length && out.length < 4; i += step) {
    if (step === -1 && endsSentence(words[i].tail)) break;
    out.push(words[i]);
    if (step === 1 && endsSentence(words[i].tail)) break;
  }
  return out;
}

/** "ba ngày, ờm, bốn ngày": the hesitation may be the only sign of a correction. */
function betweenRivals(words: Word[], i: number): boolean {
  if (i === 0 || endsSentence(words[i - 1].tail)) return false;
  const before = around(words, i - 1, -1);
  const after = around(words, i + 1, 1);
  return [isNumber, (w: Word) => SIDE.has(w.low)].some(
    (match) => before.some(match) && after.some(match),
  );
}

function isFiller(words: Word[], i: number): boolean {
  const word = words[i];
  // A reply that is nothing but "ừm" is an answer.
  if (words.length === 1) return false;
  if (HESITATION.test(word.low)) return true;
  const opening = i === 0;
  if (!(OPENING_ONLY.has(word.low) && opening) && !ISOLATED.has(word.low)) return false;
  const setOff = (opening || breaks(words[i - 1].tail)) && breaks(word.tail);
  // "Ờ, đúng" is a yes; a longer sentence follows a hesitation.
  return setOff && words.length - i > 2;
}

/**
 * Length of a restart beginning at `i` ("không... không", "bệnh nhân bị, bệnh nhân bị").
 * Words repeated with nothing between them are left alone: Vietnamese reduplicates on
 * purpose ("từ từ", "ngày ngày"). One repeated word needs a trailing-off, since
 * "Không, không đau" answers a question.
 */
function restartAt(words: Word[], i: number): number {
  for (let size = 4; size >= 1; size -= 1) {
    if (i + size * 2 > words.length) continue;
    const gap = words[i + size - 1].tail;
    if (!(size === 1 ? trailsOff(gap) : breaks(gap))) continue;
    const first = words.slice(i, i + size);
    const same = first.every(
      (w, k) =>
        w.low === words[i + size + k].low &&
        !isNumber(w) &&
        (k === size - 1 || w.tail === words[i + size + k].tail),
    );
    if (same) return size;
  }
  return 0;
}

export function cleanTranscript(input: string): Cleanup {
  const raw = input.normalize('NFC').trim();
  const { lead, words } = split(raw);
  const edits: CleanupEdit[] = [];
  const warnings = new Set<CleanupWarning>();
  if (CORRECTION.test(raw)) warnings.add('possible_self_correction');
  let capitalise = false;

  const drop = (from: number, count: number, kind: CleanupEdit['kind']) => {
    const last = words[from + count - 1];
    const end = last.start + last.text.length + last.tail.length;
    edits.push({
      kind,
      removed: raw.slice(words[from].start, end).trimEnd(),
      start: words[from].start,
      end,
    });
    const previous = words[from - 1];
    // The sentence now starts with the next word.
    if (!previous || endsSentence(previous.tail)) capitalise = true;
    words.splice(from, count);
    if (!previous) return;
    // Keep the end of the sentence when its last word goes.
    if (endsSentence(last.tail)) previous.tail = last.tail;
    else if (from === words.length) previous.tail = previous.tail.replace(/[\s,]+$/, '');
  };
  const sentenceCase = (i: number) => {
    const word = words[i];
    if (capitalise && word) {
      word.text = word.text.charAt(0).toLocaleUpperCase('vi') + word.text.slice(1);
    }
    capitalise = false;
  };

  // Hesitations first, so that "không ờm không" is then seen as a restart.
  for (let i = 0; i < words.length;) {
    if (!isFiller(words, i)) i += 1;
    else if (betweenRivals(words, i)) {
      warnings.add('possible_self_correction');
      i += 1;
    } else {
      // "không ờm không" is a restart too: the sound that goes was the break.
      const previous = words[i - 1];
      if (previous && !endsSentence(previous.tail) && words[i + 1]?.low === previous.low) {
        previous.tail = '... ';
      }
      drop(i, 1, 'hesitation');
      sentenceCase(i);
    }
  }
  for (let i = 0; i < words.length;) {
    const size = restartAt(words, i);
    if (!size) i += 1;
    else {
      drop(i, size, 'repetition');
      sentenceCase(i);
    }
  }

  return {
    rawTranscript: raw,
    cleanedTranscript: edits.length
      ? (lead + words.map((w) => w.text + w.tail).join('')).trim()
      : raw,
    edits: edits.sort((a, b) => a.start - b.start),
    warnings: [...warnings],
  };
}
