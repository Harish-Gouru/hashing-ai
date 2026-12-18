import { Suspense } from "react";
import { callBackend, getUser } from "@/lib/session";
import { markAsSeen, removeAnswer } from "../actions";
import AppShell from "../app-shell";
import CheckButton from "./check-button";

type SavedAnswer = {
  id: number;
  question: string;
  answer: string;
  status: "still_true" | "changed" | "cannot_check";
  last_checked_at: string;
  old_answer: string | null;
  reason: string | null;
  sources: string[];
};

const STATUS = {
  still_true: { text: "Still true", color: "bg-green-100 text-green-900" },
  changed: { text: "Changed", color: "bg-amber-100 text-amber-900" },
  cannot_check: { text: "Cannot check", color: "bg-slate-200 text-slate-800" },
};

const buttonStyle =
  "rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50";

function showTime(time: string) {
  return new Date(time).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function AnswerCard({ item }: { item: SavedAnswer }) {
  const status = STATUS[item.status];
  return (
    <li className="rounded-lg border border-slate-200 bg-white p-5">
      <span
        className={`rounded-full px-2.5 py-1 text-sm font-medium ${status.color}`}
      >
        {status.text}
      </span>
      <p className="mt-3 text-sm text-slate-600">{item.question}</p>

      {item.status === "changed" && item.old_answer ? (
        <dl className="mt-2 space-y-2">
          <div>
            <dt className="text-sm text-slate-600">Before</dt>
            <dd className="text-slate-600 line-through">{item.old_answer}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-600">Now</dt>
            <dd className="text-lg text-slate-900">{item.answer}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-1 text-lg text-slate-900">{item.answer}</p>
      )}

      {item.reason && (
        <p className="mt-3 text-sm text-slate-800">Why: {item.reason}</p>
      )}
      <p className="mt-3 text-sm text-slate-600">
        Source: {[...new Set(item.sources)].join(", ")}. Last checked:{" "}
        {showTime(item.last_checked_at)}
      </p>

      <div className="mt-4 flex gap-2">
        {item.status === "changed" && (
          <form action={markAsSeen.bind(null, item.id)}>
            <button className={buttonStyle}>OK, I saw it</button>
          </form>
        )}
        <form action={removeAnswer.bind(null, item.id)}>
          <button className={buttonStyle}>Remove</button>
        </form>
      </div>
    </li>
  );
}

async function Answers() {
  const user = await getUser();
  const res = await callBackend("/answers");
  if (!res.ok) throw new Error("Your answers could not be loaded.");
  const answers: SavedAnswer[] = await res.json();

  return (
    <AppShell user={user}>
      <main className="mx-auto max-w-2xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-slate-900">My answers</h1>
        <p className="mt-1 text-slate-600">
          The app checks these answers every few minutes. If a source changes,
          you see it here.
        </p>
        {answers.length === 0 ? (
          <p className="mt-6 text-slate-700">
            No answers yet. Ask a question on the home page first.
          </p>
        ) : (
          <>
            <CheckButton />
            <ul className="mt-6 space-y-4">
              {answers.map((item) => (
                <AnswerCard key={item.id} item={item} />
              ))}
            </ul>
          </>
        )}
      </main>
    </AppShell>
  );
}

export default function AnswersPage() {
  return (
    <div className="min-h-screen bg-slate-100">
      <Suspense fallback={<p className="p-6 text-slate-600">Loading...</p>}>
        <Answers />
      </Suspense>
    </div>
  );
}
