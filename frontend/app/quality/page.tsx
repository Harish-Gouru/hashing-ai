import { Suspense } from "react";
import { redirect } from "next/navigation";
import { callBackend, getUser } from "@/lib/session";
import AppShell from "../app-shell";

type Run = { id: number; started_at: string; model: string; note: string; total: number; passed: number };
type TypeScore = { test_type: string; total: number; passed: number; avg_seconds: number; avg_ai_calls: number };
type Failure = { test_id: number; test_type: string; question: string; problem: string; answer: string };
type Purpose = { purpose: string; calls: number; avg_ms: number; p95_ms: number; errors: number; input_tokens: number; output_tokens: number };
type Day = { day: string; calls: number; errors: number };
type CallError = { created_at: string; label: string; purpose: string; model: string; error: string };
type Report = {
  days: number;
  runs: Run[];
  latest_by_type: TypeScore[];
  latest_failures: Failure[];
  purposes: Purpose[];
  calls_by_day: Day[];
  answer_time: { avg_ms: number | null; questions: number };
  recent_errors: CallError[];
};

const TYPE_NAMES: Record<string, string> = {
  document: "Documents",
  sql: "Database",
  refuse: "Must refuse",
  general: "General",
  guest: "Guests",
};

const PURPOSE_NAMES: Record<string, string> = {
  plan: "Choose where to look",
  answer: "Write the answer",
  embed: "Embeddings (search)",
  rewrite: "Rewrite follow-up",
  compare: "Compare old and new answer",
  general: "General answer",
  web: "Web answer",
  rerank: "Rerank search results",
};

function percent(passed: number, total: number) {
  return total ? Math.round((100 * passed) / total) : 0;
}

function when(text: string) {
  return new Date(text).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function Card({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </div>
  );
}

function Bar({ value, max, danger = false }: { value: number; max: number; danger?: boolean }) {
  const width = max ? Math.max(2, Math.round((100 * value) / max)) : 0;
  return (
    <div className="h-2 w-full rounded-full bg-slate-100" aria-hidden="true">
      <div
        className={`h-2 rounded-full ${danger ? "bg-red-500" : "bg-blue-800"}`}
        style={{ width: `${value ? width : 0}%` }}
      />
    </div>
  );
}

const th = "px-3 py-2 font-medium";
const td = "px-3 py-2 text-slate-900";

async function Quality() {
  const user = await getUser();
  if (user.role !== "admin") redirect("/");
  const res = await callBackend("/admin/quality");
  if (!res.ok) throw new Error("The quality report could not be loaded.");
  const report: Report = await res.json();

  const latest = report.runs[0];
  const calls = report.purposes.reduce((sum, p) => sum + p.calls, 0);
  const errors = report.purposes.reduce((sum, p) => sum + p.errors, 0);
  const tokens = report.purposes.reduce((sum, p) => sum + p.input_tokens + p.output_tokens, 0);
  const maxDay = Math.max(...report.calls_by_day.map((d) => d.calls), 1);
  const answerSeconds = report.answer_time.avg_ms ? (report.answer_time.avg_ms / 1000).toFixed(1) : "-";

  return (
    <AppShell user={user}>
      <main className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-slate-900">Quality</h1>
        <p className="mt-1 text-slate-600">
          How well the AI answers the test questions, and what every AI call costs.
          Run the tests with <code className="rounded bg-slate-200 px-1">python run_evals.py</code>.
        </p>

        <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card
            label="Latest eval score"
            value={latest ? `${percent(latest.passed, latest.total)}%` : "-"}
            note={latest ? `${latest.passed} of ${latest.total} correct, ${when(latest.started_at)}` : "No eval run yet"}
          />
          <Card
            label="Time per answer"
            value={answerSeconds === "-" ? "-" : `${answerSeconds} s`}
            note={`AI time, average of ${report.answer_time.questions} ${report.answer_time.questions === 1 ? "question" : "questions"} in ${report.days} days`}
          />
          <Card label="AI calls" value={calls.toLocaleString("en-IN")} note={`${tokens.toLocaleString("en-IN")} tokens in ${report.days} days`} />
          <Card
            label="Failed AI calls"
            value={errors.toLocaleString("en-IN")}
            note={calls ? `${percent(errors, calls)}% of calls in ${report.days} days` : `In ${report.days} days`}
          />
        </section>

        <h2 className="mt-10 text-lg font-semibold text-slate-900">Latest eval run by type</h2>
        {report.latest_by_type.length === 0 ? (
          <p className="mt-2 text-slate-600">No eval run yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th className={th}>Type</th>
                  <th className={th}>Correct</th>
                  <th className={`${th} w-1/3`}>Score</th>
                  <th className={th}>Avg time</th>
                  <th className={th}>Avg AI calls</th>
                </tr>
              </thead>
              <tbody>
                {report.latest_by_type.map((t) => (
                  <tr key={t.test_type} className="border-t border-slate-200">
                    <td className={td}>{TYPE_NAMES[t.test_type] ?? t.test_type}</td>
                    <td className={td}>
                      {t.passed} of {t.total}
                    </td>
                    <td className={td}>
                      <div className="flex items-center gap-2">
                        <Bar value={t.passed} max={t.total} />
                        <span className="w-10 text-right">{percent(t.passed, t.total)}%</span>
                      </div>
                    </td>
                    <td className={td}>{t.avg_seconds} s</td>
                    <td className={td}>{t.avg_ai_calls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {report.latest_failures.length > 0 && (
          <>
            <h2 className="mt-10 text-lg font-semibold text-slate-900">
              Failed tests in the latest run
            </h2>
            <ul className="mt-3 space-y-3">
              {report.latest_failures.map((f) => (
                <li key={f.test_id} className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
                  <p className="font-medium text-slate-900">
                    {f.test_id}. {f.question}{" "}
                    <span className="font-normal text-slate-500">({TYPE_NAMES[f.test_type] ?? f.test_type})</span>
                  </p>
                  <p className="mt-1 text-red-700">Problem: {f.problem}</p>
                  {f.answer && (
                    <p className="mt-1 whitespace-pre-wrap text-slate-700">Answer: {f.answer}</p>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        <h2 className="mt-10 text-lg font-semibold text-slate-900">
          AI calls in the last {report.days} days
        </h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="mb-3 text-sm text-slate-600">Calls per day (red: failed)</p>
            <ul className="space-y-2 text-sm">
              {report.calls_by_day.map((d) => (
                <li key={d.day} className="flex items-center gap-3">
                  <span className="w-14 shrink-0 text-slate-600">{d.day}</span>
                  <div className="flex-1">
                    <Bar value={d.calls} max={maxDay} />
                    {d.errors > 0 && <Bar value={d.errors} max={maxDay} danger />}
                  </div>
                  <span className="w-16 text-right text-slate-900">{d.calls}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th className={th}>Step</th>
                  <th className={th}>Calls</th>
                  <th className={th}>Avg</th>
                  <th className={th}>Slowest 5%</th>
                  <th className={th}>Failed</th>
                </tr>
              </thead>
              <tbody>
                {report.purposes.map((p) => (
                  <tr key={p.purpose} className="border-t border-slate-200">
                    <td className={td}>{PURPOSE_NAMES[p.purpose] ?? p.purpose}</td>
                    <td className={td}>{p.calls}</td>
                    <td className={td}>{(p.avg_ms / 1000).toFixed(1)} s</td>
                    <td className={td}>{(p.p95_ms / 1000).toFixed(1)} s</td>
                    <td className={`${td} ${p.errors ? "text-red-700" : ""}`}>{p.errors}</td>
                  </tr>
                ))}
                {report.purposes.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-slate-600">
                      No AI calls yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {report.recent_errors.length > 0 && (
          <>
            <h2 className="mt-10 text-lg font-semibold text-slate-900">Recent AI errors</h2>
            <ul className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white text-sm">
              {report.recent_errors.map((e, i) => (
                <li key={i} className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-2">
                  <span className="text-slate-500">{when(e.created_at)}</span>
                  <span className="text-slate-700">
                    {PURPOSE_NAMES[e.purpose] ?? e.purpose} ({e.label})
                  </span>
                  <span className="text-red-700">{e.error}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        <h2 className="mt-10 text-lg font-semibold text-slate-900">Eval runs</h2>
        {report.runs.length === 0 ? (
          <p className="mt-2 text-slate-600">No eval run yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th className={th}>Run</th>
                  <th className={th}>Date</th>
                  <th className={th}>Model</th>
                  <th className={th}>Note</th>
                  <th className={th}>Score</th>
                </tr>
              </thead>
              <tbody>
                {report.runs.map((r) => (
                  <tr key={r.id} className="border-t border-slate-200">
                    <td className={td}>{r.id}</td>
                    <td className={td}>{when(r.started_at)}</td>
                    <td className={td}>{r.model}</td>
                    <td className={td}>{r.note || "-"}</td>
                    <td className={td}>
                      {r.passed} of {r.total} ({percent(r.passed, r.total)}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </AppShell>
  );
}

export default function QualityPage() {
  return (
    <Suspense fallback={<p className="p-6 text-slate-600">Loading...</p>}>
      <Quality />
    </Suspense>
  );
}
