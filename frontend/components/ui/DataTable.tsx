
import type { ReactNode } from "react";

export type TableColumn<T> = {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
};

type DataTableProps<T> = {
  rows: T[];
  columns: TableColumn<T>[];
  getRowKey: (row: T) => string;
  emptyMessage?: string;
};

export default function DataTable<T>({
  rows,
  columns,
  getRowKey,
  emptyMessage = "No records found.",
}: DataTableProps<T>) {
  return (
    <div className="w-full overflow-x-auto rounded-xl border border-[#E1E4DD] bg-white">
      <table className="w-full min-w-190 border-collapse text-left">
        <thead className="bg-[#F2F0EC]">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className="px-5 py-4 text-xs font-bold uppercase tracking-wide text-[#44554A]"
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-5 py-16 text-center text-sm text-[#79877C]"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr
                key={getRowKey(row)}
                className="border-t border-[#EAECE7] transition-colors hover:bg-[#FAFBF8]"
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className="px-5 py-5 text-sm text-[#25372A]"
                  >
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
