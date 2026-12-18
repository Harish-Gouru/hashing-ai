"use client";

import { useActionState } from "react";
import { demoLogin, type DemoState } from "../actions";

const start: DemoState = { error: "" };
const buttonStyle =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60";

/** One click to try the app without an account. */
export default function DemoButtons() {
  const [employeeState, employeeAction, employeePending] = useActionState(
    () => demoLogin("employee"),
    start,
  );
  const [adminState, adminAction, adminPending] = useActionState(
    () => demoLogin("admin"),
    start,
  );
  const busy = employeePending || adminPending;
  const error = employeeState.error || adminState.error;

  return (
    <div className="mt-6 border-t border-slate-200 pt-6">
      <p className="text-sm font-medium text-slate-900">Just looking around?</p>
      <p className="mt-1 text-sm text-slate-600">
        Try a demo account. No password is needed.
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <form action={employeeAction}>
          <button type="submit" disabled={busy} className={buttonStyle}>
            {employeePending ? "Opening..." : "Try as Employee"}
          </button>
        </form>
        <form action={adminAction}>
          <button type="submit" disabled={busy} className={buttonStyle}>
            {adminPending ? "Opening..." : "Try as Admin"}
          </button>
        </form>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
