"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import type { User } from "@/lib/backend";
import { logout } from "./actions";

const ICONS = {
  ask: "M12 5v14M5 12h14",
  answers: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  documents: "M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5M9 13h6M9 17h6",
  logout: "M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M6 6l12 12M18 6L6 18",
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

export default function Sidebar({ user }: { user: User }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false); // only used on small screens

  const links = [
    { href: "/", label: "Ask a question", icon: "ask" as const },
    { href: "/answers", label: "My answers", icon: "answers" as const },
    ...(user.role === "admin"
      ? [{ href: "/documents", label: "Documents", icon: "documents" as const }]
      : []),
  ];

  return (
    <>
      {/* Top bar for small screens */}
      <div className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open the menu"
          className="rounded-md p-1.5 text-slate-700 hover:bg-slate-100"
        >
          <Icon name="menu" />
        </button>
        <span className="text-lg font-semibold text-slate-900">Hashing.AI</span>
      </div>

      {open && (
        <div
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/30 md:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-slate-50 transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-5 py-5">
          <Link
            href="/"
            onClick={() => setOpen(false)}
            className="text-xl font-semibold text-slate-900"
          >
            Hashing.AI
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close the menu"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 md:hidden"
          >
            <Icon name="close" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3" aria-label="Main">
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-slate-800 ${
                  active ? "bg-slate-200 font-medium" : "hover:bg-slate-100"
                }`}
              >
                <Icon name={link.icon} />
                <span className="flex-1">{link.label}</span>
                {link.href === "/answers" && !!user.changed_answers && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                    {user.changed_answers} changed
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 border-t border-slate-200 px-4 py-4">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-900 text-sm font-medium text-white"
          >
            {user.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900">
              {user.name}
            </p>
            <p className="truncate text-xs text-slate-600">{user.role}</p>
          </div>
          <form action={logout}>
            <button
              aria-label="Log out"
              title="Log out"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
            >
              <Icon name="logout" />
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
