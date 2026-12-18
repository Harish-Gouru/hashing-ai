import { Suspense } from "react";
import { getUser } from "@/lib/session";
import AppShell from "./app-shell";
import ChatInput from "./chat/chat-input";

const SUGGESTIONS = [
  "How many annual leave days do I get?",
  "What is the hotel limit per night in a metro city?",
  "How many projects are active?",
  "Explain RAG in simple words",
];

// Guests can use general chat only.
const GUEST_SUGGESTIONS = [
  "Explain RAG in simple words",
  "Write a short leave request email",
  "What is the difference between SQL and NoSQL?",
  "Give me 3 tips for a job interview",
];

async function NewChat() {
  const user = await getUser();
  const firstName = user.name.split(" ")[0];
  const isGuest = user.role === "guest";
  return (
    <AppShell user={user}>
      <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl flex-col justify-center px-6 py-10 md:min-h-screen">
        <h1 className="text-center text-3xl font-semibold text-slate-900">
          How can I help you, {firstName}?
        </h1>
        <p className="mb-8 mt-2 text-center text-slate-600">
          {isGuest
            ? "Ask me anything. Company data is only for company employees."
            : "Ask about company documents, data or anything else. Every answer shows where it came from."}
        </p>
        <ChatInput
          chatId={null}
          suggestions={isGuest ? GUEST_SUGGESTIONS : SUGGESTIONS}
          companyAccess={!isGuest}
        />
      </main>
    </AppShell>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<p className="p-6 text-slate-600">Loading...</p>}>
      <NewChat />
    </Suspense>
  );
}
