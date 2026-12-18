import Link from "next/link";
import MessageActions from "./message-actions";
import SourceDetails from "./source-details";
import type { AnswerKind, ChatMessage } from "./types";

const LABELS: Record<AnswerKind, { text: string; style: string }> = {
  company: { text: "Company data", style: "bg-blue-100 text-blue-900" },
  general: {
    text: "General knowledge (not from company data)",
    style: "bg-violet-100 text-violet-900",
  },
  web: { text: "Web search", style: "bg-emerald-100 text-emerald-900" },
};

export default function MessageItem({
  message,
  readOnly = false,
}: {
  message: ChatMessage;
  readOnly?: boolean;
}) {
  return (
    <li>
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-slate-200 px-4 py-2.5 text-slate-900">
          {message.question}
        </p>
      </div>
      <div className="mt-4">
        {message.hidden ? (
          <p className="italic text-slate-600">
            This answer is hidden. Its source file was deleted, or you cannot open
            it now.
          </p>
        ) : (
          <>
            {message.found && (
              <p
                className={`mb-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${LABELS[message.kind ?? "company"].style}`}
              >
                {LABELS[message.kind ?? "company"].text}
              </p>
            )}
            <p className="whitespace-pre-wrap leading-7 text-slate-900">
              {message.answer}
            </p>
            {message.sources.map((source, index) => (
              <SourceDetails key={index} source={source} />
            ))}
            {message.answer_status === "changed" && (
              <Link
                href="/answers"
                className="mt-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-sm text-amber-900 hover:underline"
              >
                This answer has changed. See My answers.
              </Link>
            )}
            {message.answer_status === "cannot_check" && (
              <Link
                href="/answers"
                className="mt-3 inline-block rounded-full bg-slate-200 px-3 py-1 text-sm text-slate-800 hover:underline"
              >
                This answer cannot be checked now. See My answers.
              </Link>
            )}
            {!readOnly && (
              <MessageActions
                messageId={message.id}
                answer={message.answer}
                feedback={message.feedback}
              />
            )}
          </>
        )}
      </div>
    </li>
  );
}
