export type Column = {
  name: string;
  label: string;
  type: "text" | "date" | "int" | "hours" | "employee" | "project" | "choice";
  choices: string[];
  required: boolean;
};

export type TableInfo = { name: string; label: string; columns: Column[] };

export type Named = { id: number; name: string };

export type CompanyInfo = {
  tables: TableInfo[];
  employees: Named[];
  projects: Named[];
};

export type Row = Record<string, string | number | null> & { id: number };

/** Turn a saved value into text that people can read. */
export function showValue(column: Column, value: unknown, info: CompanyInfo) {
  if (value === null || value === undefined || value === "") return "-";
  if (column.type === "employee") {
    return info.employees.find((e) => e.id === Number(value))?.name ?? `#${value}`;
  }
  if (column.type === "project") {
    return info.projects.find((p) => p.id === Number(value))?.name ?? `#${value}`;
  }
  if (column.type === "choice") return String(value).replace("_", " ");
  if (column.type === "int" && column.name === "amount_inr") {
    return `Rs. ${Number(value).toLocaleString("en-IN")}`;
  }
  return String(value);
}
