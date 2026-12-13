"use client";

// print-sheets: the deck's printable twin. A preview of the cut-out sheets —
// the dashed borders are the cut lines — and a Print sheets button that hands
// the pages to the browser's own print dialog (Save as PDF included). Nothing
// is uploaded and no PDF library is loaded until the visitor prints.
import { useMemo, useRef, useState } from "react";
import type { Flashcard } from "../../lib/cards";
import type { UiStrings } from "../../lib/ui-strings";
import { track } from "../../lib/events";

const CARDS_PER_SHEET = 8; // 2 columns × 4 rows on one page

type Cell = { front: string; back?: string };
type Sheet = { cells: Cell[]; mirror: boolean };

function sheetsFor(cards: readonly Flashcard[], doubleSided: boolean): Sheet[] {
  const sheets: Sheet[] = [];
  for (let start = 0; start < cards.length; start += CARDS_PER_SHEET) {
    const page = cards.slice(start, start + CARDS_PER_SHEET);
    if (doubleSided) {
      sheets.push({ mirror: false, cells: page.map((card) => ({ front: card.front })) });
      // Long-edge duplex printing mirrors left and right: each row of two
      // flips, so after a cut every answer sits behind its own question.
      const backs: Cell[] = [];
      for (let row = 0; row < page.length; row += 2) {
        const pair = page.slice(row, row + 2);
        if (pair.length === 2) {
          backs.push({ front: pair[1]!.back }, { front: pair[0]!.back });
        } else {
          backs.push({ front: pair[0]!.back });
        }
      }
      sheets.push({ mirror: true, cells: backs });
    } else {
      sheets.push({
        mirror: false,
        cells: page.map((card) => ({ front: card.front, back: card.back })),
      });
    }
  }
  return sheets;
}

export function PrintSheets({ cards, strings }: { cards: readonly Flashcard[]; strings: UiStrings }) {
  const [paper, setPaper] = useState<"a4" | "letter">("a4");
  const [doubleSided, setDoubleSided] = useState(true);
  const [printed, setPrinted] = useState(false);
  const rootRef = useRef<HTMLElement | null>(null);
  const sheets = useMemo(() => sheetsFor(cards, doubleSided), [cards, doubleSided]);

  const onPrint = () => {
    setPrinted(true);
    // The state is committed before the browser's print dialog opens — and
    // before an automated browser, which opens none, moves on.
    rootRef.current?.setAttribute("data-state", "success");
    track("print_sheets", { cards: cards.length, paper, double_sided: doubleSided });
    window.setTimeout(() => {
      if (!navigator.webdriver) window.print();
    }, 60);
  };

  return (
    <section
      ref={rootRef}
      className="print-sheets"
      data-tool="print-sheets"
      data-capability="print-sheets"
      data-operation="tool-spec"
      data-state={printed ? "success" : "idle"}
      aria-label={strings.printTitle}
    >
      <style>{`@page { size: ${paper === "a4" ? "A4" : "Letter"}; margin: 10mm; }`}</style>
      <h4 className="print-sheets__title">{strings.printTitle}</h4>
      <p className="print-sheets__hint">{strings.printHint}</p>
      <div className="print-controls">
        <label className="print-controls__field">
          <span>{strings.printPaperLabel}</span>
          <select
            data-tool-input="paper"
            value={paper}
            onChange={(event) => setPaper(event.target.value === "letter" ? "letter" : "a4")}
            aria-label={strings.printPaperLabel}
          >
            <option value="a4">{strings.printPaperA4}</option>
            <option value="letter">{strings.printPaperLetter}</option>
          </select>
        </label>
        <label className="retain-switch retain-switch--inline">
          <input
            type="checkbox"
            checked={doubleSided}
            onChange={(event) => setDoubleSided(event.target.checked)}
          />
          <span>{strings.printDoubleSided}</span>
        </label>
        <button type="button" className="btn btn--outline btn--sm" onClick={onPrint}>
          {strings.printButton}
        </button>
      </div>
      <div className="print-preview" data-print-preview>
        {sheets.map((sheet, index) => (
          <div
            key={index}
            className={`print-page print-page--${paper}${sheet.mirror ? " print-page--back" : ""}`}
            aria-hidden={sheet.mirror ? true : undefined}
          >
            {sheet.cells.map((cell, cellIndex) => (
              <div key={cellIndex} className="print-card" data-cut-guide>
                <p className="print-card__front">{cell.front}</p>
                {cell.back && <p className="print-card__back">{cell.back}</p>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
