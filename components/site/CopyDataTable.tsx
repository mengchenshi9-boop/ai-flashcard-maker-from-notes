import { Fragment } from "react";
import { renderCopy } from "../../lib/copy-render";
import { formatDateLong } from "../../lib/dates";
import { formatMessage, uiStringsFor } from "../../lib/ui-strings";
import type { PageTable } from "../../lib/content";

type UiStrings = ReturnType<typeof uiStringsFor>;

// The one renderer for tables that ride inside copy (a section's table, an
// FAQ item's table): the same .table-wrap > .compare-table markup the pricing
// comparison table uses, so the shared recipe-styles rules style it on every
// page and no page keeps a table rule of its own. The label column's header
// comes from the table's own labelHeader when the copy sets one, else the
// caller's generic label. A table that names a checked date prints that date
// once under its heading, and every row carrying a sourceUrl prints its
// source link in the line under the table — a comparison that says "checked"
// with no link to the pages it was checked against reads as a claim with no
// evidence.
export function sourceLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function tableSources(table: PageTable, skipOwn: boolean): [string, string][] {
  const seen = new Set<string>();
  const out: [string, string][] = [];
  for (const row of table.rows) {
    const url = row.sourceUrl;
    if (!url || seen.has(url)) continue;
    if (skipOwn && (url.startsWith("/") || url.includes("aiflashcardmakerfromnotes.com"))) continue;
    seen.add(url);
    out.push([url, sourceLabel(url)]);
  }
  return out;
}

export function CopyDataTable({
  table,
  fallbackLabel,
  strings,
}: {
  table: PageTable;
  fallbackLabel: string;
  strings: UiStrings;
}) {
  const sources = tableSources(table, false);
  return (
    <>
      {table.lastCheckedAt ? (
        <p className="table-checked">
          {formatMessage(strings.tableChecked, { date: formatDateLong(table.lastCheckedAt) })}
        </p>
      ) : null}
      <div className="table-wrap">
        <table className="compare-table">
          {table.caption ? <caption>{renderCopy(table.caption)}</caption> : null}
          <thead>
            <tr>
              <th scope="col">{table.labelHeader ?? fallbackLabel}</th>
              {table.columns.map((column) => (
                <th scope="col" key={column}>
                  {renderCopy(column)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => {
              const label = row.label ?? row.cells[0];
              const values = row.label ? row.cells : row.cells.slice(1);
              return (
                <tr key={label}>
                  <th scope="row">{renderCopy(label)}</th>
                  {table.columns.map((column, index) => (
                    <td key={column}>{renderCopy(values[Math.min(index, values.length - 1)])}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {sources.length ? (
        <p className="table-sources">
          {strings.tableSourcesLabel}:{" "}
          {sources.map(([url, label], index) => (
            <Fragment key={url}>
              <a href={url} rel="noopener">
                {label}
              </a>
              {index < sources.length - 1 ? ", " : ""}
            </Fragment>
          ))}
        </p>
      ) : null}
    </>
  );
}
