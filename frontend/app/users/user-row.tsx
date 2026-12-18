"use client";

import { useState, useTransition } from "react";
import { changeUserRole, deleteUser, type RowState } from "../actions";

export type AppUser = {
  id: number;
  name: string;
  email: string;
  role: "guest" | "employee" | "admin";
  is_demo?: boolean;
};

const ROLES = [
  { value: "guest", label: "Guest (general chat only)" },
  { value: "employee", label: "Employee (company data)" },
  { value: "admin", label: "Admin (everything)" },
];

const empty: RowState = { message: "", error: "" };

export default function UserRow({
  user,
  isMe,
  readOnly = false,
}: {
  user: AppUser;
  isMe: boolean;
  /** The demo admin can look, but not change anything. */
  readOnly?: boolean;
}) {
  const [note, setNote] = useState<RowState>(empty);
  const [confirming, setConfirming] = useState(false);
  const [role, setRole] = useState<string>(user.role);
  const [busy, startWork] = useTransition();

  function changeRole(next: string) {
    const before = role;
    setRole(next);
    setNote(empty);
    startWork(async () => {
      const result = await changeUserRole(user.id, next);
      setNote(result);
      if (result.error) setRole(before); // the change did not work, so show the old role
    });
  }

  function remove() {
    startWork(async () => {
      const result = await deleteUser(user.id);
      setNote(result);
      setConfirming(false);
    });
  }

  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-slate-900">
            {user.name}
            {isMe && <span className="ml-2 text-xs text-slate-500">(you)</span>}
            {user.is_demo && (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                demo
              </span>
            )}
          </span>
          <span className="block truncate text-sm text-slate-600">{user.email}</span>
        </span>
        <span className="flex items-center gap-2">
          <label htmlFor={`role-${user.id}`} className="sr-only">
            Role of {user.name}
          </label>
          <select
            id={`role-${user.id}`}
            value={role}
            disabled={isMe || readOnly || busy}
            onChange={(event) => changeRole(event.target.value)}
            title={isMe ? "You cannot change your own role" : undefined}
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-800 disabled:opacity-60"
          >
            {ROLES.map((role) => (
              <option key={role.value} value={role.value}>
                {role.label}
              </option>
            ))}
          </select>
          {!isMe && !readOnly && !confirming && (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={busy}
              className="rounded-md px-2 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-60"
            >
              Delete
            </button>
          )}
        </span>
      </div>
      {confirming && (
        <div className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-900">
          Delete {user.name}? Their chats and saved answers are deleted too. This
          cannot be undone.
          <span className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="rounded-md bg-red-700 px-3 py-1 text-white hover:bg-red-800 disabled:opacity-60"
            >
              {busy ? "Deleting..." : "Delete"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="rounded-md border border-red-300 px-3 py-1 hover:bg-white"
            >
              Cancel
            </button>
          </span>
        </div>
      )}
      {note.message && (
        <p role="status" className="mt-2 text-sm text-green-800">
          {note.message}
        </p>
      )}
      {note.error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {note.error}
        </p>
      )}
    </li>
  );
}
