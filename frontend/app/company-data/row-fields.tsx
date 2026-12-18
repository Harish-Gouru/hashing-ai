import type { CompanyInfo, Row, TableInfo } from "./types";

const inputStyle =
  "mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-200";

/** One input for each column, used to add a row and to edit a row. */
export default function RowFields({
  table,
  info,
  row,
}: {
  table: TableInfo;
  info: CompanyInfo;
  row?: Row;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {table.columns.map((column) => {
        const value = row?.[column.name];
        const start = value === null || value === undefined ? "" : String(value);
        const id = `${table.name}-${row?.id ?? "new"}-${column.name}`;
        const options =
          column.type === "employee"
            ? info.employees.map((e) => ({ value: String(e.id), label: e.name }))
            : column.type === "project"
              ? info.projects.map((p) => ({ value: String(p.id), label: p.name }))
              : column.type === "choice"
                ? column.choices.map((c) => ({ value: c, label: c.replace("_", " ") }))
                : null;
        return (
          <label key={column.name} htmlFor={id} className="block text-sm text-slate-700">
            {column.label}
            {!column.required && <span className="text-slate-500"> (optional)</span>}
            {options ? (
              <select
                id={id}
                name={column.name}
                defaultValue={start}
                required={column.required}
                className={inputStyle}
              >
                <option value="">Choose...</option>
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id={id}
                name={column.name}
                defaultValue={start}
                required={column.required}
                type={
                  column.type === "date"
                    ? "date"
                    : column.type === "text"
                      ? "text"
                      : "number"
                }
                step={column.type === "hours" ? "0.5" : column.type === "int" ? "1" : undefined}
                min={column.type === "hours" ? "0.5" : column.type === "int" ? "1" : undefined}
                max={column.type === "hours" ? "12" : undefined}
                maxLength={column.type === "text" ? 100 : undefined}
                className={inputStyle}
              />
            )}
          </label>
        );
      })}
    </div>
  );
}
