// A real Anki deck package (.apkg): a zip holding collection.anki2 — a
// SQLite database in Anki's schema 11 — and the media index. Built entirely
// in the visitor's browser with sql.js (the engine's glue script and wasm are
// served from this site at /vendor/, loaded on the first export only).
//
// The package imports into Anki desktop, AnkiDroid and AnkiMobile via
// File → Import, like any .apkg shared between students.

import { zipSync } from "fflate";

export type ApkgCard = { front: string; back: string; source: string };

type SqlJsDatabase = {
  run: (sql: string, params?: unknown[]) => unknown;
  exec: (sql: string) => { columns: string[]; values: unknown[][] }[];
  export: () => Uint8Array;
};
type SqlJsStatic = { Database: new () => SqlJsDatabase };

const MODEL_ID = 1743465600000;
const DECK_ID = 1743465600001;
const DECK_NAME = "AI Flashcard Maker From Notes";

let loader: Promise<SqlJsStatic> | null = null;

function loadSqlJs(): Promise<SqlJsStatic> {
  if (typeof window === "undefined") return Promise.reject(new Error("apkg_requires_browser"));
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    const existing = (window as unknown as { initSqlJs?: SqlJsStatic }).initSqlJs;
    if (existing) return resolve(existing);
    const script = document.createElement("script");
    script.src = "/vendor/sql-wasm-browser.js";
    script.async = true;
    script.onload = () => {
      const init = (window as unknown as { initSqlJs?: (config?: unknown) => Promise<SqlJsStatic> }).initSqlJs;
      if (!init) return reject(new Error("apkg_glue_loaded_without_init"));
      // sql.js's glue asks for its default binary name ("sql-wasm.wasm");
      // the browser build we vendor is sql-wasm-browser.wasm.
      resolve(init({ locateFile: (file: string) => `/vendor/${file === "sql-wasm.wasm" ? "sql-wasm-browser.wasm" : file}` }));
    };
    script.onerror = () => reject(new Error("apkg_engine_unavailable"));
    document.head.appendChild(script);
  });
  return loader;
}

async function sha1Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Anki note guids are 10 characters over a 91-symbol alphabet.
const GUID_ALPHABET = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&()*+,-./:;<=>?@[]^_`{|}~";
function guidFor(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < seed.length; i += 1) {
    h1 = Math.imul(h1 ^ seed.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + seed.charCodeAt(i) * (i + 1), 0x85ebca6b) >>> 0;
  }
  let value = BigInt(h1) * BigInt(4294967296) + BigInt(h2);
  let out = "";
  for (let i = 0; i < 10; i += 1) {
    out += GUID_ALPHABET[Number(value % BigInt(91))];
    value /= BigInt(91);
  }
  return out;
}

function escapeField(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");
}

const MODEL_JSON = JSON.stringify({
  [String(MODEL_ID)]: {
    id: MODEL_ID,
    name: "AI Flashcard Maker (with source)",
    type: 0,
    mod: Math.floor(MODEL_ID / 1000),
    usn: -1,
    sortf: 0,
    did: DECK_ID,
    tmpls: [
      {
        name: "Card 1",
        ord: 0,
        qfmt: "{{Front}}",
        afmt: "{{FrontSide}}\n<hr id=answer>\n{{Back}}\n<div class=source>{{Source}}</div>",
        bqfmt: "",
        bafmt: "",
        did: null,
        bfont: "",
        bsize: 0,
      },
    ],
    flds: [
      { name: "Front", ord: 0, sticky: false, rtl: false, font: "Arial", size: 20, media: [] },
      { name: "Back", ord: 1, sticky: false, rtl: false, font: "Arial", size: 20, media: [] },
      { name: "Source", ord: 2, sticky: false, rtl: false, font: "Arial", size: 14, media: [] },
    ],
    css: ".card{font-family:arial;font-size:20px;text-align:center;color:black;background-color:white}.source{margin-top:14px;font-size:14px;color:#555}",
    latexPre: "\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n",
    latexPost: "\\end{document}",
    latexsvg: false,
    req: [[0, "any", [0]]],
    tags: [],
    vers: [],
  },
});

const DECKS_JSON = JSON.stringify({
  "1": {
    id: 1,
    name: "Default",
    desc: "",
    dyn: false,
    conf: 1,
    usn: -1,
    crud: 0,
    mod: Math.floor(MODEL_ID / 1000),
    collapsed: false,
    browserCollapsed: false,
    newToday: [0, 0],
    revToday: [0, 0],
    lrnToday: [0, 0],
    timeToday: [0, 0],
    extendedLimit: 0,
    extendedLimitSane: false,
  },
  [String(DECK_ID)]: {
    id: DECK_ID,
    name: DECK_NAME,
    desc: "Made with AI Flashcard Maker From Notes — every card names the line it came from.",
    dyn: false,
    conf: 1,
    usn: -1,
    crud: 0,
    mod: Math.floor(MODEL_ID / 1000),
    collapsed: false,
    browserCollapsed: false,
    newToday: [0, 0],
    revToday: [0, 0],
    lrnToday: [0, 0],
    timeToday: [0, 0],
    extendedLimit: 0,
    extendedLimitSane: false,
  },
});

const DCONF_JSON = JSON.stringify({
  "1": {
    id: 1,
    name: "Default",
    new: { bury: true, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 7], order: 1, perDay: 20 },
    rev: { bury: true, ease4: 1.3, fuzz: 0.05, ivlFct: 1, maxIvl: 36500, minSpace: 1, perDay: 200 },
    lapse: { delays: [10], leechAction: 1, leechFails: 8, minInt: 1, mult: 0 },
    maxTaken: 60,
    timer: 0,
    autoplay: true,
    replayq: true,
    mod: 0,
    usn: -1,
  },
});

/** Build the .apkg bytes for the deck the visitor sees. */
export async function buildApkg(cards: ApkgCard[]): Promise<Uint8Array> {
  if (!cards.length) throw new Error("apkg_empty_deck");
  const SQL = await loadSqlJs();
  const db = new SQL.Database();

  db.run(`
    CREATE TABLE col (id integer primary key, crt integer, mod integer, scm integer, ver integer, dty integer, usn integer, ls integer, conf text, models text, decks text, dconf text, tags text);
    CREATE TABLE notes (id integer primary key, guid text, mid integer, mod integer, usn integer, tags text, flds text, sfld integer, csum integer, flags integer, data text);
    CREATE TABLE cards (id integer primary key, nid integer, did integer, ord integer, mod integer, usn integer, type integer, queue integer, due integer, ivl integer, factor integer, reps integer, lapses integer, left integer, odue integer, odid integer, flags integer, data text);
    CREATE TABLE revlog (id integer primary key, cid integer, usn integer, ease integer, ivl integer, lastIvl integer, factor integer, time integer, type integer);
    CREATE TABLE graves (usn integer, oid integer, type integer);
    CREATE INDEX ix_notes_usn ON notes (usn);
    CREATE INDEX ix_cards_usn ON cards (usn);
    CREATE INDEX ix_revlog_usn ON revlog (usn);
    CREATE INDEX ix_cards_nid ON cards (nid);
    CREATE INDEX ix_cards_sched ON cards (did, queue, due);
    CREATE INDEX ix_revlog_cid ON revlog (cid);
    CREATE INDEX ix_notes_csum ON notes (csum);
  `);

  const nowSeconds = Math.floor(Date.now() / 1000);
  const nowMillis = Date.now();
  const conf = JSON.stringify({
    nextPos: 1,
    sortKey: "",
    collapseTime: 1200,
    dayLearnFirst: false,
    estTimes: true,
    activeDecks: [1],
    sortType: "noteFld",
    curDeck: 1,
    newBury: true,
    newSpread: 0,
    dueCounts: true,
    curModel: String(MODEL_ID),
    lastOptimize: nowSeconds,
    timeLim: 0,
  });
  db.run(
    "INSERT INTO col (id, crt, mod, scm, ver, dty, usn, ls, conf, models, decks, dconf, tags) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [1, nowSeconds, nowSeconds, nowMillis, 11, 0, 0, 0, conf, MODEL_JSON, DECKS_JSON, DCONF_JSON, ""],
  );

  db.run("BEGIN");
  try {
    for (let i = 0; i < cards.length; i += 1) {
      const card = cards[i];
      const front = escapeField(card.front);
      const back = escapeField(card.back);
      const source = escapeField(card.source);
      const sfld = card.front;
      const csum = parseInt((await sha1Hex(sfld)).slice(0, 8), 16);
      const noteId = nowMillis + i * 2;
      const cardId = nowMillis + i * 2 + 1;
      const guid = guidFor(`${card.front}\u001f${card.back}`);
      db.run(
        "INSERT INTO notes (id, guid, mid, mod, usn, tags, flds, sfld, csum, flags, data) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        [noteId, guid, MODEL_ID, nowSeconds, -1, "", [front, back, source].join("\u001f"), sfld, csum, 0, ""],
      );
      db.run(
        "INSERT INTO cards (id, nid, did, ord, mod, usn, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags, data) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [cardId, noteId, DECK_ID, 0, nowSeconds, -1, 0, 0, i + 1, 0, 0, 0, 0, 0, 0, 0, 0, ""],
      );
    }
    db.run("COMMIT");
  } catch (error) {
    db.run("ROLLBACK");
    throw error;
  }

  const dbBytes = db.export();
  const mediaBytes = new TextEncoder().encode("{}");
  return zipSync({ "collection.anki2": dbBytes, media: mediaBytes }, { level: 6 });
}
