"use client";

import { useActionState, useRef, useState } from "react";
import { sendMessage, type SendState } from "../actions";
import Icon from "../ui/icons";

const start: SendState = { question: "", error: "" };

export default function ChatInput({
  chatId,
  suggestions = [],
}: {
  chatId: number | null;
  suggestions?: string[];
}) {
  const [state, formAction, isPending] = useActionState(
    sendMessage.bind(null, chatId),
    start,
  );
  const [waitingFor, setWaitingFor] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  function askNow(question: string) {
    if (!boxRef.current || isPending) return;
    boxRef.current.value = question;
    formRef.current?.requestSubmit();
  }

  return (
    <div>
      {isPending && (
        <div className="mb-6" aria-live="polite">
          <div className="flex justify-end">
            <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-slate-200 px-4 py-2.5 text-slate-900">
              {waitingFor}
            </p>
          </div>
          <p className="mt-4 animate-pulse text-slate-600">Thinking...</p>
        </div>
      )}

      <form
        ref={formRef}
        action={formAction}
        onSubmit={() => setWaitingFor(boxRef.current?.value.trim() ?? "")}
        className="flex items-end gap-2 rounded-2xl border border-slate-300 bg-white p-2 shadow-sm focus-within:border-blue-700 focus-within:ring-2 focus-within:ring-blue-200"
      >
        <label htmlFor="question" className="sr-only">
          Ask about company documents or data
        </label>
        <textarea
          ref={boxRef}
          id="question"
          name="question"
          required
          minLength={3}
          maxLength={500}
          rows={1}
          defaultValue={state.error ? state.question : ""}
          placeholder={
            chatId === null
              ? "Ask about company documents or data"
              : "Ask a follow-up question"
          }
          onKeyDown={(event) => {
            // Enter sends. Shift + Enter makes a new line.
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              if (!isPending) formRef.current?.requestSubmit();
            }
          }}
          className="max-h-48 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-slate-900 outline-none [field-sizing:content]"
        />
        <button
          type="submit"
          disabled={isPending}
          aria-label="Send"
          title="Send (Enter)"
          className="rounded-xl bg-blue-900 p-2.5 text-white hover:bg-blue-800 disabled:opacity-50"
        >
          <Icon name="send" />
        </button>
      </form>

      {!isPending && state.error && (
        <p className="mt-2 text-sm text-red-700" role="alert">
          {state.error}
        </p>
      )}

      {suggestions.length > 0 && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {suggestions.map((question) => (
            <button
              key={question}
              type="button"
              onClick={() => askNow(question)}
              disabled={isPending}
              className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {question}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
