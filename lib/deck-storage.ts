// The deck a visitor made, kept in this browser so coming back to the site
// hands it back (growth: returning visitors had no reason to come back —
// the deck vanished with the tab). localStorage only, never sent anywhere;
// a broken or blocked store degrades to "no saved deck".
import type { Flashcard } from "./cards";

const KEY_NOTES = "afm_saved_deck_notes";
const KEY_AUDIO = "afm_saved_deck_audio";

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or a full quota: the deck simply is not kept.
  }
}

function read(key: string): unknown {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function remove(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing to do: the store is unavailable.
  }
}

function readCards(value: unknown): Flashcard[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const cards = value.filter(
    (card): card is Flashcard =>
      typeof card === "object" &&
      card !== null &&
      typeof (card as Flashcard).front === "string" &&
      typeof (card as Flashcard).back === "string" &&
      ((card as Flashcard).type === "Question" ||
        (card as Flashcard).type === "Definition" ||
        (card as Flashcard).type === "Cloze")
  );
  return cards.length > 0 ? cards : null;
}

// notes-to-deck: the cards alone are the whole result.
export function saveNotesDeck(cards: Flashcard[]) {
  write(KEY_NOTES, cards);
}

export function loadNotesDeck(): Flashcard[] | null {
  return readCards(read(KEY_NOTES));
}

export function clearNotesDeck() {
  remove(KEY_NOTES);
}

// lecture-audio-to-deck: the result keeps the transcript with the deck, so a
// restored session shows the transcript the cards came from.
export type SavedAudioDeck = { transcript: string; cards: Flashcard[] };

export function saveAudioDeck(payload: SavedAudioDeck) {
  write(KEY_AUDIO, payload);
}

export function loadAudioDeck(): SavedAudioDeck | null {
  const raw = read(KEY_AUDIO);
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as { transcript?: unknown; cards?: unknown };
  const cards = readCards(record.cards);
  if (!cards) return null;
  return { transcript: typeof record.transcript === "string" ? record.transcript : "", cards };
}

export function clearAudioDeck() {
  remove(KEY_AUDIO);
}
