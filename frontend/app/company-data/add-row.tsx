"use client";

import { useActionState, useState } from "react";
import { saveCompanyRow, type RowState } from "../actions";
import RowFields from "./row-fields";
import type { CompanyInfo, TableInfo } from "./types";

const empty: RowState = { message: "", error: "" };

export default function AddRow({ table, info }: { table: TableInfo; info: CompanyInfo }) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [state, formAction, saving] = useActionState(
    async (_previous: RowState, formData: FormData) => {
      const result = await saveCompanyRow(table.name, null, formData);
      if (!result.error) setFormKey((k) => k + 1); // empty the form after it works
      return result;
    },
    empty,
  );

  return (
    <div className="mt-6">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md bg-blue-900 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
        >
          + Add {table.label.toLowerCase().replace(/s$/, "")}
        </button>
      ) : (
        <form
          key={formKey}
          action={formAction}
          className="rounded-lg border border-slate-200 bg-white p-4"
        >
          <h2 className="mb-3 font-medium text-slate-900">
            New {table.label.toLowerCase().replace(/s$/, "")}
          </h2>
          <RowFields table={table} info={info} />
          <div className="mt-4 flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-blue-900 px-4 py-1.5 text-sm text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        </form>
      )}
      {state.message && (
        <p role="status" className="mt-2 text-sm text-green-800">
          {state.message}
        </p>
      )}
      {state.error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
    </div>
  );
}
