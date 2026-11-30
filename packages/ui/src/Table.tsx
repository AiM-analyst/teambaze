import * as React from "react";

/* NOTE: Table must stay a Server Component (no "use client").
 * Dashboard pages pass `columns` (with `render` closures) and `getRowId`
 * from Server Components. Functions cannot cross the Server → Client
 * boundary, so marking Table as a Client Component breaks the production
 * build. Table needs no client features (no state, effects, or handlers) —
 * it renders static markup, including Client children like <Badge>, which
 * Server Components are allowed to render. */

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  numeric?: boolean;
}

export interface TableProps<T> {
  columns: Array<Column<T>>;
  rows: Array<T>;
  getRowId: (row: T, index: number) => string;
  caption: string;
  emptyMessage?: string;
}

/** Accessible data table with sticky header styling. */
export function Table<T>({ columns, rows, getRowId, caption, emptyMessage = "No rows yet." }: TableProps<T>) {
  return (
    <div className="tb-table-wrap" role="region" aria-label={caption} tabIndex={0}>
      <table className="tb-table">
        <caption className="tb-sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={c.numeric ? "tb-table__num" : ""}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="tb-table__empty">
                {emptyMessage}
              </td>
            </tr>
          )}
          {rows.map((row, i) => (
            <tr key={getRowId(row, i)}>
              {columns.map((c) => (
                <td key={c.key} className={c.numeric ? "tb-table__num" : ""}>
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
