"use client";

import { useState, useSyncExternalStore } from "react";
import { deleteChat, renameChat, shareChat, stopSharing } from "../actions";
import Icon from "../ui/icons";

type Panel = "" | "menu" | "rename" | "delete" | "share";

const smallButton =
  "rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60";

function useOrigin() {
  return useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
}

export default function ChatHeader({
  chatId,
  title,
  shareToken,
}: {
  chatId: number;
  title: string;
  shareToken: string | null;
}) {
  const [panel, setPanel] = useState<Panel>("");
  const [token, setToken] = useState(shareToken);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const origin = useOrigin();
  const link = token ? `${origin}/shared/${token}` : "";

  function open(next: Panel) {
    setError("");
    setPanel(panel === next ? "" : next);
  }

  async function run(action: () => Promise<{ error: string }>) {
    setBusy(true);
    const result = await action();
    setBusy(false);
    setError(result.error);
    return !result.error;
  }

  return (
    <header
      className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100/95 px-6 py-3 backdrop-blur"
      onKeyDown={(event) => event.key === "Escape" && setPanel("")}
    >
      <div className="mx-auto flex max-w-3xl items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate font-medium text-slate-900">
          {title}
        </h1>
        <button
          type="button"
          onClick={() => open("share")}
          aria-expanded={panel === "share"}
          className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-slate-700 hover:bg-slate-200"
        >
          <Icon name="share" size={16} />
          Share
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={() => open("menu")}
            aria-label="More options"
            aria-expanded={panel === "menu"}
            className="rounded-md p-1.5 text-slate-700 hover:bg-slate-200"
          >
            <Icon name="more" />
          </button>
          {panel === "menu" && (
            <div className="absolute right-0 z-20 mt-1 w-40 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
              <button
                type="button"
                onClick={() => setPanel("rename")}
                className="block w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-slate-100"
              >
                Rename
              </button>
              <button
                type="button"
                onClick={() => setPanel("delete")}
                className="block w-full px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50"
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-3xl">
        {panel === "rename" && (
          <form
            action={async (formData) => {
              if (await run(() => renameChat(chatId, formData))) setPanel("");
            }}
            className="mt-3 flex flex-wrap items-center gap-2"
          >
            <label htmlFor="chat-title" className="sr-only">
              Chat name
            </label>
            <input
              id="chat-title"
              name="title"
              defaultValue={title}
              maxLength={100}
              required
              autoFocus
              className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-slate-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-200"
            />
            <button disabled={busy} className={smallButton}>
              Save
            </button>
            <button type="button" onClick={() => setPanel("")} className={smallButton}>
              Cancel
            </button>
          </form>
        )}

        {panel === "delete" && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-red-50 p-3">
            <p className="w-full text-sm text-slate-800">
              Delete this chat? Its answers stay in My answers.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => deleteChat(chatId))}
              className="rounded-md bg-red-700 px-3 py-1 text-sm text-white hover:bg-red-800 disabled:opacity-60"
            >
              {busy ? "Deleting..." : "Delete"}
            </button>
            <button type="button" onClick={() => setPanel("")} className={smallButton}>
              Cancel
            </button>
          </div>
        )}

        {panel === "share" && (
          <div className="mt-3 rounded-md border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-700">
              People in your company who log in can read this chat with the link.
              They cannot see answers from files they are not allowed to open.
            </p>
            {token ? (
              <>
                <div className="mt-3 flex gap-2">
                  <label htmlFor="share-link" className="sr-only">
                    Share link
                  </label>
                  <input
                    id="share-link"
                    readOnly
                    value={link}
                    onFocus={(event) => event.target.select()}
                    className="min-w-0 flex-1 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(link);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      } catch {
                        setError("Copy did not work. Select the link and copy it.");
                      }
                    }}
                    className={smallButton}
                  >
                    {copied ? "Copied" : "Copy link"}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    if (await run(() => stopSharing(chatId))) setToken(null);
                  }}
                  className="mt-3 text-sm text-red-700 hover:underline"
                >
                  Stop sharing
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const result = await shareChat(chatId);
                  setBusy(false);
                  setError(result.error);
                  setToken(result.token);
                }}
                className="mt-3 rounded-md bg-blue-900 px-3 py-1.5 text-sm text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {busy ? "Making the link..." : "Create a link"}
              </button>
            )}
          </div>
        )}

        {error && (
          <p className="mt-2 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
      </div>
    </header>
  );
}
