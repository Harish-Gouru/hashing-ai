"use client";

import { useActionState, useState, useTransition } from "react";
import { deleteCompanyRow, saveCompanyRow, type RowState } from "../actions";
import RowFields from "./row-fields";
import { showValue, type CompanyInfo, type Row, type TableInfo } from "./types";

const empty: RowState = { message: "", error: "" };

const PENCIL = "M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16v4zM13.5 6.5l4 4";
const TRASH =
  "M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3";

function SmallIcon({ path }: { path: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

const iconButton =
  "rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40";

export default function CompanyRow({
  table,
  info,
  row,
}: {
  table: TableInfo;
  info: CompanyInfo;
  row: Row;
}) {
  const [mode, setMode] = useState<"" | "edit" | "delete">("");
  const [note, setNote] = useState<RowState>(empty);
  const [deleting, startDelete] = useTransition();
  const [, editAction, saving] = useActionState(
    async (_previous: RowState, formData: FormData) => {
      const result = await saveCompanyRow(table.name, row.id, formData);
      setNote(result);
      if (!result.error) setMode("");
      return result;
    },
    empty,
  );
  const span = table.columns.length + 2;

  function remove() {
    startDelete(async () => {
      const result = await deleteCompanyRow(table.name, row.id);
      setNote(result);
      if (!result.error) setMode("");
    });
  }

  return (
    <>
      <tr className="border-t border-slate-200 align-top">
        <td className="px-3 py-2 text-slate-500">{row.id}</td>
        {table.columns.map((column) => (
          <td key={column.name} className="px-3 py-2 text-slate-900">
            {showValue(column, row[column.name], info)}
          </td>
        ))}
        <td className="whitespace-nowrap px-2 py-1 text-right">
          <button type="button" className={iconButton} title="Edit" aria-label={`Edit row ${row.id}`}
            onClick={() => { setNote(empty); setMode(mode === "edit" ? "" : "edit"); }}>
            <SmallIcon path={PENCIL} />
          </button>
          <button type="button" className={iconButton} title="Delete" aria-label={`Delete row ${row.id}`}
            onClick={() => { setNote(empty); setMode(mode === "delete" ? "" : "delete"); }}>
            <SmallIcon path={TRASH} />
          </button>
        </td>
      </tr>
      {mode === "edit" && (
        <tr>
          <td colSpan={span} className="bg-slate-50 px-3 py-3">
            <form action={editAction}>
              <RowFields table={table} info={info} row={row} />
              <div className="mt-3 flex gap-2">
                <button type="submit" disabled={saving}
                  className="rounded-md bg-blue-900 px-4 py-1.5 text-sm text-white hover:bg-blue-800 disabled:opacity-60">
                  {saving ? "Saving..." : "Save"}
                </button>
                <button type="button" onClick={() => setMode("")}
                  className="rounded-md border border-slate-300 px-4 py-1.5 text-sm text-slate-700 hover:bg-white">
                  Cancel
                </button>
              </div>
            </form>
          </td>
        </tr>
      )}
      {mode === "delete" && (
        <tr>
          <td colSpan={span} className="bg-red-50 px-3 py-3 text-sm text-red-900">
            Delete row {row.id}? Saved answers that used it will be checked again.
            <span className="ml-3 inline-flex gap-2">
              <button type="button" onClick={remove} disabled={deleting}
                className="rounded-md bg-red-700 px-3 py-1 text-white hover:bg-red-800 disabled:opacity-60">
                {deleting ? "Deleting..." : "Delete"}
              </button>
              <button type="button" onClick={() => setMode("")}
                className="rounded-md border border-red-300 px-3 py-1 hover:bg-white">
                Cancel
              </button>
            </span>
          </td>
        </tr>
      )}
      {(note.error || note.message) && (
        <tr>
          <td colSpan={span} className="px-3 pb-2">
            <p role={note.error ? "alert" : "status"}
              className={`text-sm ${note.error ? "text-red-700" : "text-green-800"}`}>
              {note.error || note.message}
            </p>
          </td>
        </tr>
      )}
    </>
  );
}
