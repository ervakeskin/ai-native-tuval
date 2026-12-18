import type { BlockViewProps } from "./types";

export function TableBlock({ data }: BlockViewProps<"table">) {
  if (!data.columns.length && !data.rows.length) return <p className="text-sm text-muted">Tablo boş.</p>;
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        {data.columns.length > 0 && (
          <thead>
            <tr>
              {data.columns.map((c, i) => (
                <th key={i} className="border-b border-line px-2 py-1.5 text-left text-xs font-medium text-muted">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {data.rows.map((row, r) => (
            <tr key={r} className="border-b border-line/60 last:border-0">
              {row.map((cell, c) => (
                <td key={c} className={`px-2 py-1.5 ${typeof cell === "number" ? "text-right tabular-nums" : ""}`}>
                  {String(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
