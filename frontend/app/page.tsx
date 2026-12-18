import { Suspense } from "react";
import { getUser } from "@/lib/session";
import AppShell from "./app-shell";
import ChatInput from "./chat/chat-input";

const SUGGESTIONS = [
  "How many annual leave days do I get?",
  "What is the hotel limit per night in a metro city?",
  "How many projects are active?",
  "What were the total sales in October 2026?",
];

async function NewChat() {
  const user = await getUser();
  const firstName = user.name.split(" ")[0];
  return (
    <AppShell user={user}>
      <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl flex-col justify-center px-6 py-10 md:min-h-screen">
        <h1 className="text-center text-3xl font-semibold text-slate-900">
          How can I help you, {firstName}?
        </h1>
        <p className="mb-8 mt-2 text-center text-slate-600">
          Ask about company documents or data. Every answer shows its source.
        </p>
        <ChatInput chatId={null} suggestions={SUGGESTIONS} />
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
