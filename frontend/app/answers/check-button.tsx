"use client";

import { useActionState } from "react";
import { checkAnswers } from "../actions";

export default function CheckButton() {
  const [state, formAction, isPending] = useActionState(checkAnswers, {
    message: "",
    error: "",
  });

  return (
    <form action={formAction} className="mt-5 flex items-center gap-4">
      <button
        type="submit"
        disabled={isPending}
        className="rounded-md bg-blue-900 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
      >
        {isPending ? "Checking..." : "Check now"}
      </button>
      <p
        aria-live="polite"
        className={`text-sm ${state.error ? "text-red-700" : "text-green-800"}`}
      >
        {!isPending && (state.error || state.message)}
      </p>
    </form>
  );
}
