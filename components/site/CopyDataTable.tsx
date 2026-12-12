import { renderCopy } from "../../lib/copy-render";
import type { PageTable } from "../../lib/content";

// The one renderer for tables that ride inside copy (a section's table, an
// FAQ item's table): the same .table-wrap > .compare-table markup the pricing
// comparison table uses, so the shared recipe-styles rules style it on every
// page and no page keeps a table rule of its own. The label column's header
// comes from the table's own labelHeader when the copy sets one, else the
// caller's generic label.
export function CopyDataTable({ table, fallbackLabel }: { table: PageTable; fallbackLabel: string }) {
  return (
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
  );
}
