"use client";

import { useState } from "react";
import { setFeedback } from "../actions";
import Icon from "../ui/icons";

const buttonStyle =
  "rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900";

export default function MessageActions({
  messageId,
  answer,
  feedback,
}: {
  messageId: number;
  answer: string;
  feedback: number | null;
}) {
  const [copied, setCopied] = useState(false);
  const [vote, setVote] = useState(feedback ?? 0);

  async function copy() {
    try {
      await navigator.clipboard.writeText(answer);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Copy is not allowed in this browser. Nothing else to do.
    }
  }

  async function sendVote(value: -1 | 1) {
    const next = vote === value ? 0 : value; // click again to remove it
    const before = vote;
    setVote(next);
    const { error } = await setFeedback(messageId, next);
    if (error) setVote(before);
  }

  return (
    <div className="mt-2 flex items-center gap-1">
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : "Copy the answer"}
        title={copied ? "Copied" : "Copy"}
        className={buttonStyle}
      >
        <Icon name={copied ? "check" : "copy"} size={16} />
      </button>
      <button
        type="button"
        onClick={() => sendVote(1)}
        aria-label="Good answer"
        aria-pressed={vote === 1}
        title="Good answer"
        className={`${buttonStyle} ${vote === 1 ? "bg-green-100 text-green-800" : ""}`}
      >
        <Icon name="up" size={16} />
      </button>
      <button
        type="button"
        onClick={() => sendVote(-1)}
        aria-label="Bad answer"
        aria-pressed={vote === -1}
        title="Bad answer"
        className={`${buttonStyle} ${vote === -1 ? "bg-red-100 text-red-800" : ""}`}
      >
        <Icon name="down" size={16} />
      </button>
    </div>
  );
}
