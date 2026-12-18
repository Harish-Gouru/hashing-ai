"use client";

import { useActionState } from "react";
import { ask, type AskState, type Source } from "./actions";

const start: AskState = {
  question: "",
  answer: "",
  sources: [],
  error: "",
};

function SourceDetails({ source }: { source: Source }) {
  if (source.type === "document") {
    return (
      <details className="mt-3 text-sm text-slate-700">
        <summary className="cursor-pointer">
          Source: {source.file_name}, page {source.page_number}
        </summary>
        <p className="mt-2 whitespace-pre-line rounded-md bg-slate-100 p-3">
          {source.content}
        </p>
      </details>
    );
  }
  return (
    <details className="mt-3 text-sm text-slate-700">
      <summary className="cursor-pointer">Source: company database</summary>
      <pre className="mt-2 whitespace-pre-wrap break-words rounded-md bg-slate-100 p-3">
        {source.sql}
      </pre>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full text-left">
          <thead>
            <tr>
              {source.columns.map((column, index) => (
                <th key={index} className="border-b border-slate-300 py-1 pr-4">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {source.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((value, index) => (
                  <td key={index} className="border-b border-slate-200 py-1 pr-4">
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {source.more_rows && <p className="mt-1">Only the first rows are shown.</p>}
    </details>
  );
}

export default function AskForm() {
  const [state, formAction, isPending] = useActionState(ask, start);

  return (
    <section className="mt-8">
      <form action={formAction}>
        <label
          htmlFor="question"
          className="block text-sm font-medium text-slate-700"
        >
          Ask about company documents or data
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="question"
            name="question"
            required
            minLength={3}
            maxLength={500}
            defaultValue={state.error ? state.question : ""}
            placeholder="How many annual leave days do I get?"
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-200"
          />
          <button
            type="submit"
            disabled={isPending}
            className="rounded-md bg-blue-900 px-4 py-2 font-medium text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {isPending ? "Thinking..." : "Ask"}
          </button>
        </div>
      </form>

      <div aria-live="polite">
        {!isPending && state.error && (
          <p className="mt-4 text-sm text-red-700">{state.error}</p>
        )}
        {!isPending && state.answer && (
          <article className="mt-4 rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-sm text-slate-600">{state.question}</p>
            <p className="mt-2 text-lg text-slate-900">{state.answer}</p>
            {state.sources.map((source, index) => (
              <SourceDetails key={index} source={source} />
            ))}
          </article>
        )}
      </div>
    </section>
  );
}
