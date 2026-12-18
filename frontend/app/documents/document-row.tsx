"use client";

import { useActionState, useState } from "react";
import {
  changeAccess,
  deleteDocument,
  replaceFile,
  type RowState,
} from "../actions";

export type CompanyDocument = {
  id: number;
  file_name: string;
  version: number;
  access_role: "employee" | "admin";
};

type Mode = "" | "edit" | "update" | "delete";

const empty: RowState = { message: "", error: "" };
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const iconButton =
  "rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40";
const smallButton =
  "rounded-md border border-slate-300 px-3 py-1 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60";

function Icon({ path }: { path: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

const PENCIL = "M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16v4zM13.5 6.5l4 4";
const UPLOAD = "M12 15V4M7 9l5-5 5 5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4";
const TRASH =
  "M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3";

export default function DocumentRow({ document }: { document: CompanyDocument }) {
  const [mode, setMode] = useState<Mode>("");
  const [note, setNote] = useState<RowState>(empty);

  // Run an action, show its message, and close the panel if it worked.
  function run(action: (formData: FormData) => Promise<RowState>) {
    return async (_previous: RowState, formData: FormData) => {
      const result = await action(formData);
      setNote(result);
      if (!result.error) setMode("");
      return result;
    };
  }

  const [, editAction, editing] = useActionState(
    run((formData) => changeAccess(document.id, formData)),
    empty,
  );
  const [, updateAction, updating] = useActionState(
    run((formData) => replaceFile(document.id, formData)),
    empty,
  );
  const [, deleteAction, deleting] = useActionState(
    run(() => deleteDocument(document.id)),
    empty,
  );
  const busy = editing || updating || deleting;

  function open(next: Mode) {
    setNote(empty);
    setMode(mode === next ? "" : next);
  }

  return (
    <li className="px-4 py-3">
      <div className="flex items-center justify-between gap-4">
        <span className="min-w-0 break-words text-slate-900">
          {document.file_name}
        </span>
        <div className="flex shrink-0 items-center gap-3">
          <span className="text-sm text-slate-600">
            Version {document.version},{" "}
            {document.access_role === "admin" ? "admins only" : "everyone"}
          </span>
          <div className="flex">
            <button
              type="button"
              onClick={() => open("edit")}
              disabled={busy}
              aria-label={`Edit who can see ${document.file_name}`}
              title="Edit who can see it"
              className={iconButton}
            >
              <Icon path={PENCIL} />
            </button>
            <button
              type="button"
              onClick={() => open("update")}
              disabled={busy}
              aria-label={`Upload a new version of ${document.file_name}`}
              title="Upload a new version"
              className={iconButton}
            >
              <Icon path={UPLOAD} />
            </button>
            <button
              type="button"
              onClick={() => open("delete")}
              disabled={busy}
              aria-label={`Delete ${document.file_name}`}
              title="Delete"
              className={`${iconButton} hover:bg-red-50 hover:text-red-700`}
            >
              <Icon path={TRASH} />
            </button>
          </div>
        </div>
      </div>

      {mode === "edit" && (
        <form
          action={editAction}
          className="mt-3 flex flex-wrap items-center gap-4 rounded-md bg-slate-50 p-3"
        >
          <fieldset className="flex gap-4 text-sm text-slate-800">
            <legend className="sr-only">Who can ask about this file?</legend>
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                name="access_role"
                value="admin"
                defaultChecked={document.access_role === "admin"}
              />
              Admins only
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                name="access_role"
                value="employee"
                defaultChecked={document.access_role === "employee"}
              />
              Everyone
            </label>
          </fieldset>
          <button disabled={busy} className={smallButton}>
            {editing ? "Saving..." : "Save"}
          </button>
          <button type="button" onClick={() => setMode("")} className={smallButton}>
            Cancel
          </button>
        </form>
      )}

      {mode === "update" && (
        <form
          action={updateAction}
          className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-slate-50 p-3"
        >
          <input
            name="file"
            type="file"
            accept="application/pdf,.pdf"
            required
            aria-label={`New version of ${document.file_name}`}
            onChange={(event) => {
              const size = event.target.files?.[0]?.size ?? 0;
              event.target.setCustomValidity(
                size > MAX_FILE_SIZE ? "This file is bigger than 5 MB." : "",
              );
            }}
            className="min-w-0 text-sm text-slate-700 file:mr-3 file:rounded-md file:border file:border-solid file:border-slate-300 file:bg-white file:px-3 file:py-1 file:text-slate-700"
          />
          <button disabled={busy} className={smallButton}>
            {updating ? "Uploading..." : "Upload"}
          </button>
          <button type="button" onClick={() => setMode("")} className={smallButton}>
            Cancel
          </button>
          <p className="w-full text-sm text-slate-600">
            The file keeps the name {document.file_name}. Answers that used it
            are checked again.
          </p>
        </form>
      )}

      {mode === "delete" && (
        <form
          action={deleteAction}
          className="mt-3 flex flex-wrap items-center gap-3 rounded-md bg-red-50 p-3"
        >
          <p className="w-full text-sm text-slate-800">
            Delete {document.file_name}? Answers that used it will show
            &quot;Cannot check&quot;.
          </p>
          <button
            disabled={busy}
            className="rounded-md bg-red-700 px-3 py-1 text-sm text-white hover:bg-red-800 disabled:opacity-60"
          >
            {deleting ? "Deleting..." : "Delete"}
          </button>
          <button type="button" onClick={() => setMode("")} className={smallButton}>
            Cancel
          </button>
        </form>
      )}

      <div aria-live="polite">
        {!busy && (note.error || note.message) && (
          <p
            className={`mt-2 text-sm ${note.error ? "text-red-700" : "text-green-800"}`}
          >
            {note.error || note.message}
          </p>
        )}
      </div>
    </li>
  );
}
