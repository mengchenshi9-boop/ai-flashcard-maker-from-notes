// The card-extraction engine: pure functions from lines of notes to
// question, definition and cloze cards, each carrying the line it came from.
// This runs in the visitor's browser on their own notes; nothing here touches
// the network. The rules are the product: they are written to make the kinds
// of cards students actually drill (a term and its meaning, a question asked
// and answered, a sentence with one fact blanked out).

export type CardType = "Question" | "Definition" | "Cloze";

export type SourceLine = {
  /** The line's own text, trimmed. */
  text: string;
  /** 1-based line number within the source the visitor gave. */
  number: number;
  /** Extra context when the source names it: "page 3", "slide 2". */
  context?: string;
};

export type Flashcard = {
  type: CardType;
  front: string;
  back: string;
  /** The line number the card was drawn from. */
  line: number;
  /** The visitor-facing anchor: "From line 4 of lecture.pdf (page 2)". */
  anchor: string;
};

export type AnchorFn = (line: SourceLine) => string;

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "if", "then", "than", "that", "this", "these", "those",
  "with", "without", "from", "into", "onto", "for", "of", "to", "in", "on", "at", "by", "as",
  "is", "are", "was", "were", "be", "been", "being", "it", "its", "their", "there", "here",
  "when", "where", "which", "who", "whom", "whose", "what", "why", "how", "not", "no", "yes",
  "also", "only", "just", "very", "much", "many", "more", "most", "some", "any", "each",
  "every", "both", "few", "other", "another", "such", "own", "same", "so", "because", "while",
  "about", "after", "before", "under", "over", "between", "through", "during", "against",
  "within", "above", "below", "up", "down", "out", "off", "again", "further", "once", "can",
  "will", "would", "could", "should", "may", "might", "must", "have", "has", "had", "do",
  "does", "did", "make", "makes", "made", "one", "two", "new",
]);

const MAX_CARDS = 400;

function cleanLine(raw: string): string {
  let line = raw.replace(/\s+/g, " ").trim();
  // Bullets and plain list markers are formatting, not content.
  line = line.replace(/^[-•*·‣–]\s+/, "");
  line = line.replace(/^\d{1,3}[.)]\s+/, "");
  return line;
}

function usable(line: string): boolean {
  if (line.length < 12) return false;
  // Headings and fragments without a verb-shaped middle rarely make cards.
  return /\p{L}/u.test(line);
}

function questionCard(text: string, line: SourceLine, anchor: AnchorFn): Flashcard | null {
  // A question asked and answered in one line: "What does X do? It unwinds…"
  // A "Q: … A: …" line is handled by the sheet rule below, so the question
  // and the answer come out without their labels.
  const inline = /^q(?:uestion)?\s*[:.]/i.test(text) ? null : text.match(/^(.{10,240}?\?)\s+(.{2,300})$/);
  if (inline) {
    return { type: "Question", front: inline[1], back: inline[2].trim(), line: line.number, anchor: anchor(line) };
  }
  // Flashcard-sheet style: "Q: … A: …" (or "Question: … Answer: …")
  const sheet = text.match(/^q(?:uestion)?\s*[:.]\s*(.+?)\s+a(?:ns(?:wer)?)?\s*[:.]\s*(.+)$/i);
  if (sheet) {
    const front = sheet[1].trim().endsWith("?") ? sheet[1].trim() : `${sheet[1].trim()}?`;
    return { type: "Question", front, back: sheet[2].trim(), line: line.number, anchor: anchor(line) };
  }
  return null;
}

function definitionCard(text: string, line: SourceLine, anchor: AnchorFn): Flashcard | null {
  // "Term — definition", "Term: definition", "Term := definition".
  const dashed = text.match(/^(.{2,64}?)\s*(?:—|–|--|:=|:)\s*(.{8,300})$/);
  if (dashed) {
    const term = dashed[1].trim();
    if (term && /\p{L}/u.test(term) && !term.endsWith(",") && term.split(" ").length <= 8) {
      const plural = /s$/i.test(term) && !/ss$/i.test(term);
      return {
        type: "Definition",
        front: `What ${plural ? "are" : "is"} ${term}?`,
        back: dashed[2].trim(),
        line: line.number,
        anchor: anchor(line),
      };
    }
  }
  // "Term is/are/means/refers to definition."
  const verbal = text.match(/^(.{2,64}?)\s+(?:is|are|means|refers to|is defined as|describes)\s+(.{8,300})$/i);
  if (verbal) {
    const term = verbal[1].trim();
    if (term && /\p{L}/u.test(term) && term.split(" ").length <= 8) {
      // "Mitochondria are …" asks "What are"; a word that merely ends in s
      // ("Photosynthesis is …") is not plural: the sentence's own verb decides.
      const plural = /\bare\b/i.test(verbal[0]);
      return {
        type: "Definition",
        front: `What ${plural ? "are" : "is"} ${term}?`,
        back: verbal[2].trim(),
        line: line.number,
        anchor: anchor(line),
      };
    }
  }
  return null;
}

function clozeCard(text: string, line: SourceLine, anchor: AnchorFn): Flashcard | null {
  const words = text.split(" ");
  // Three words is enough for a card ("Mitochondria make ATP." blanks ATP);
  // below that a fragment would make a card with nothing to recall.
  if (words.length < 3 || words.length > 60) return null;
  const bareOf = (w: string) => w.replace(/[^\p{L}\p{N}'-]/gu, "");
  let index = -1;
  // Passes, best first: a mid-sentence content word, then an acronym anywhere
  // (ATP, DNA), then any long-enough word past the first, then a long first
  // word. One of them almost always finds the fact a student should recall.
  for (let pass = 0; pass < 4 && index < 0; pass += 1) {
    const minLength = pass === 0 ? 5 : pass === 3 ? 4 : 2;
    for (let i = 1; i < words.length; i += 1) {
      const bare = bareOf(words[i]);
      if (bare.length < minLength) continue;
      if (pass <= 1 && STOPWORDS.has(bare.toLowerCase())) continue;
      if (pass === 1 && !/^\p{Lu}{2,}$/u.test(bare)) continue;
      if (/^\d+([.,:]\d+)*$/.test(bare)) continue;
      index = i;
      break;
    }
    if (index < 0 && pass === 3) {
      const first = bareOf(words[0]);
      if (first.length >= 4 && !/^\d+/.test(first)) index = 0;
    }
  }
  if (index < 0) return null;
  const bare = words[index].replace(/[^\p{L}\p{N}'-]/gu, "");
  const blanked = words.slice();
  blanked[index] = "[…]";
  return {
    type: "Cloze",
    front: blanked.join(" "),
    back: bare,
    line: line.number,
    anchor: anchor(line),
  };
}

/** Extract cards from ordered source lines. One card per line at most, the
 * first rule that fits wins, duplicates are dropped, and the deck is capped
 * so a whole textbook cannot freeze the tab. A line no rule fits and that is
 * longer than one card can hold (a pasted prose paragraph) is split into its
 * sentences and each sentence tried on its own, each sentence keeping the
 * paragraph's own line number so the anchor still points where the
 * visitor's text has it. */
export function extractCards(lines: SourceLine[], anchor: AnchorFn): Flashcard[] {
  const cards: Flashcard[] = [];
  const seen = new Set<string>();
  const tryLine = (line: SourceLine): boolean => {
    const text = cleanLine(line.text);
    if (!usable(text)) return false;
    const card = questionCard(text, line, anchor) ?? definitionCard(text, line, anchor) ?? clozeCard(text, line, anchor);
    if (!card) return false;
    const key = `${card.front}\u0000${card.back}`.toLowerCase();
    if (seen.has(key)) return true;
    seen.add(key);
    cards.push(card);
    return true;
  };
  for (const line of lines) {
    if (cards.length >= MAX_CARDS) break;
    if (tryLine(line)) continue;
    // Prose fallback: a paragraph over the cloze ceiling yields nothing on
    // its own — split it into sentences and try each sentence, still on the
    // paragraph's line number.
    if (line.text.trim().split(/\s+/).length <= 60) continue;
    for (const sentence of sentencesFromText(line.text)) {
      if (cards.length >= MAX_CARDS) break;
      tryLine({ text: sentence.text, number: line.number });
    }
  }
  return cards;
}

/** Split a transcript or prose text into sentence "lines" so each carries its
 * own anchor. Used by the recording tool, where the source is one paragraph
 * of speech. */
export function sentencesFromText(text: string): SourceLine[] {
  const sentences = (text.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);
  return sentences.map((text, i) => ({ text, number: i + 1 }));
}

/** The count line above the deck: "6 cards — 2 definition, 3 question, 1 cloze". */
export function deckCountLine(count: number, cards: Flashcard[], words: { card: string; cards: string; question: string; definition: string; cloze: string }): string {
  const tally = (type: CardType) => cards.filter((c) => c.type === type).length;
  const parts: string[] = [];
  const push = (n: number, label: string) => {
    if (n > 0) parts.push(`${n} ${label}${n === 1 ? "" : "s"}`);
  };
  push(tally("Question"), words.question);
  push(tally("Definition"), words.definition);
  push(tally("Cloze"), words.cloze);
  const noun = count === 1 ? words.card : words.cards;
  return parts.length ? `${count} ${noun} — ${parts.join(", ")}` : `${count} ${noun}`;
}

/** The deck as CSV: Front,Back,Type,Source — quoted cells, CRLF rows. */
export function deckToCsv(cards: Flashcard[]): string {
  const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const rows = cards.map((c) => [c.front, c.back, c.type, c.anchor].map(cell).join(","));
  return ["Front,Back,Type,Source", ...rows].join("\r\n");
}
