"use client";

import { useActionState } from "react";
import { register, type RegisterState } from "../actions";

const inputStyle =
  "mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-200";

const start: RegisterState = { name: "", email: "", error: "" };

export default function RegisterForm() {
  const [state, formAction, isPending] = useActionState(register, start);

  return (
    <form action={formAction} className="space-y-4">
      <label className="block text-sm font-medium text-slate-700">
        Name
        <input
          name="name"
          autoComplete="name"
          required
          maxLength={80}
          defaultValue={state.name}
          className={inputStyle}
        />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={200}
          defaultValue={state.email}
          className={inputStyle}
        />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Password
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={200}
          className={inputStyle}
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          At least 8 characters.
        </span>
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Type the password again
        <input
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={200}
          className={inputStyle}
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={isPending}
        className="w-full rounded-md bg-blue-900 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
      >
        {isPending ? "Creating account..." : "Create account"}
      </button>
    </form>
  );
}
