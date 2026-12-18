import { Suspense } from "react";
import Link from "next/link";
import { callBackend, getUser } from "@/lib/session";
import AppShell from "../../app-shell";
import MessageItem from "../../chat/message-item";
import type { ChatMessage } from "../../chat/types";

type SharedChat = { title: string; owner_name: string; messages: ChatMessage[] };

async function Shared({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await getUser();
  const res = await callBackend(`/shared/${encodeURIComponent(token)}`);

  let content: React.ReactNode;
  if (res.status === 404) {
    content = (
      <p className="text-slate-700">
        This link does not work anymore. The person may have stopped sharing it.
      </p>
    );
  } else if (!res.ok) {
    throw new Error("This chat could not be loaded.");
  } else {
    const chat: SharedChat = await res.json();
    content = (
      <>
        <p className="text-sm text-slate-600">Shared by {chat.owner_name}</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">{chat.title}</h1>
        <ul className="mt-8 space-y-10">
          {chat.messages.map((message) => (
            <MessageItem key={message.id} message={message} readOnly />
          ))}
        </ul>
      </>
    );
  }

  return (
    <AppShell user={user}>
      <main className="mx-auto max-w-3xl px-6 py-10">
        {content}
        <p className="mt-12 border-t border-slate-200 pt-4 text-sm text-slate-600">
          This is a read-only copy.{" "}
          <Link href="/" className="text-blue-900 underline">
            Start your own chat
          </Link>
        </p>
      </main>
    </AppShell>
  );
}

export default function SharedPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense fallback={<p className="p-6 text-slate-600">Loading...</p>}>
      <Shared params={params} />
    </Suspense>
  );
}
