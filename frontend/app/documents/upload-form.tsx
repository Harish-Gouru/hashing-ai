"use client";

import { useActionState } from "react";
import { uploadDocument } from "../actions";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function UploadForm() {
  const [state, formAction, isPending] = useActionState(uploadDocument, {
    message: "",
    error: "",
  });

  return (
    <form
      action={formAction}
      className="mt-6 space-y-5 rounded-lg border border-slate-200 bg-white p-5"
    >
      <label className="block text-sm font-medium text-slate-700">
        PDF file (up to 5 MB)
        <input
          name="file"
          type="file"
          accept="application/pdf,.pdf"
          required
          onChange={(event) => {
            const size = event.target.files?.[0]?.size ?? 0;
            event.target.setCustomValidity(
              size > MAX_FILE_SIZE ? "This file is bigger than 5 MB." : "",
            );
          }}
          className="mt-2 block w-full text-sm text-slate-700 file:mr-3 file:rounded-md file:border file:border-solid file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-slate-700"
        />
      </label>
      <fieldset>
        <legend className="text-sm font-medium text-slate-700">
          Who can ask about this file?
        </legend>
        <div className="mt-2 flex gap-6 text-slate-800">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="access_role"
              value="employee"
              defaultChecked
            />
            Everyone
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="access_role" value="admin" />
            Admins only
          </label>
        </div>
      </fieldset>
      <button
        type="submit"
        disabled={isPending}
        className="rounded-md bg-blue-900 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
      >
        {isPending ? "Uploading..." : "Upload"}
      </button>
      <div aria-live="polite">
        {!isPending && state.error && (
          <p className="text-sm text-red-700">{state.error}</p>
        )}
        {!isPending && state.message && (
          <p className="text-sm text-green-800">{state.message}</p>
        )}
      </div>
    </form>
  );
}
