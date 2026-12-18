import { Suspense } from "react";
import { notFound } from "next/navigation";
import { callBackend, getUser } from "@/lib/session";
import AppShell from "../../app-shell";
import ChatHeader from "../chat-header";
import ChatInput from "../chat-input";
import MessageItem from "../message-item";
import ScrollToEnd from "../scroll-to-end";
import type { ChatDetail } from "../types";

async function Chat({ params }: { params: Promise<{ id: string }> }) {
  const chatId = Number((await params).id);
  if (!Number.isInteger(chatId) || chatId < 1) notFound();
  const user = await getUser();
  const res = await callBackend(`/chats/${chatId}`);
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error("This chat could not be loaded.");
  const chat: ChatDetail = await res.json();

  return (
    <AppShell user={user}>
      <div className="flex min-h-screen flex-col">
        <ChatHeader
          key={chat.id}
          chatId={chat.id}
          title={chat.title}
          shareToken={chat.share_token}
        />
        <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-8">
          <ul className="space-y-10">
            {chat.messages.map((message) => (
              <MessageItem key={message.id} message={message} />
            ))}
          </ul>
          <ScrollToEnd count={chat.messages.length} />
        </main>
        <div className="sticky bottom-0 bg-gradient-to-t from-slate-100 from-70% to-transparent pb-6 pt-4">
          <div className="mx-auto max-w-3xl px-6">
            <ChatInput
              key={chat.id}
              chatId={chat.id}
              companyAccess={user.role !== "guest"}
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function ChatPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-slate-600">Loading...</p>}>
      <Chat params={params} />
    </Suspense>
  );
}
