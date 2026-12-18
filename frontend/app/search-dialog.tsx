"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { searchChats } from "./actions";
import type { ChatSummary } from "./chat/types";
import Icon from "./ui/icons";

export default function SearchDialog({
  recentChats,
  onClose,
}: {
  recentChats: ChatSummary[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; chats: ChatSummary[] }>({
    query: "",
    chats: [],
  });
  const words = query.trim();

  useEffect(() => {
    if (!words) return;
    // Wait a moment after typing stops, so we do not search on every key.
    const timer = setTimeout(async () => {
      setFound({ query: words, chats: await searchChats(words) });
    }, 300);
    return () => clearTimeout(timer);
  }, [words]);

  const searching = words !== "" && found.query !== words;
  const results = words ? found.chats : recentChats.slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/30 px-4 pt-24"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search chats"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-xl"
      >
        <div className="flex items-center gap-2 border-b border-slate-200 px-4">
          <Icon name="search" />
          <label htmlFor="search-chats" className="sr-only">
            Search chats
          </label>
          <input
            id="search-chats"
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search your chats"
            maxLength={100}
            className="flex-1 py-3 text-slate-900 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
        <div className="max-h-96 overflow-y-auto py-2" aria-live="polite">
          {!words && (
            <p className="px-4 py-1 text-xs font-medium text-slate-500">Recent</p>
          )}
          {searching && <p className="px-4 py-3 text-sm text-slate-600">Searching...</p>}
          {!searching && results.length === 0 && (
            <p className="px-4 py-3 text-sm text-slate-600">
              {words ? "No chats found." : "No chats yet."}
            </p>
          )}
          {!searching &&
            results.map((chat) => (
              <Link
                key={chat.id}
                href={`/chat/${chat.id}`}
                onClick={onClose}
                className="block px-4 py-2 hover:bg-slate-100"
              >
                <span className="block truncate text-slate-900">{chat.title}</span>
                {chat.match && chat.match !== chat.title && (
                  <span className="block truncate text-sm text-slate-600">
                    {chat.match}
                  </span>
                )}
              </Link>
            ))}
        </div>
      </div>
    </div>
  );
}
