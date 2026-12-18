"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { User } from "@/lib/backend";
import { logout } from "./actions";
import type { ChatSummary } from "./chat/types";
import Icon, { type IconName } from "./ui/icons";
import SearchDialog from "./search-dialog";

export const MIN_WIDTH = 220;
export const MAX_WIDTH = 420;

function clamp(width: number) {
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width)));
}

function remember(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

export default function Sidebar({
  user,
  chats,
  startCollapsed,
  startWidth,
}: {
  user: User;
  chats: ChatSummary[];
  startCollapsed: boolean;
  startWidth: number;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false); // the menu on small screens
  const [collapsed, setCollapsed] = useState(startCollapsed);
  const [width, setWidth] = useState(startWidth);
  const [searching, setSearching] = useState(false);

  // Ctrl + K opens the search, like in Claude.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearching(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function toggleCollapsed() {
    remember("sidebar_collapsed", collapsed ? "0" : "1");
    setCollapsed(!collapsed);
  }

  function changeWidth(next: number) {
    const value = clamp(next);
    setWidth(value);
    remember("sidebar_width", String(value));
  }

  function startResize(event: React.PointerEvent<HTMLDivElement>) {
    const handle = event.currentTarget;
    const startX = event.clientX;
    const startWidth = width;
    handle.setPointerCapture(event.pointerId);
    const move = (e: PointerEvent) => setWidth(clamp(startWidth + e.clientX - startX));
    const stop = (e: PointerEvent) => {
      changeWidth(startWidth + e.clientX - startX);
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
  }

  const links: { href: string; label: string; icon: IconName }[] = [
    // Guests have no company answers, so they do not need My answers.
    ...(user.role !== "guest"
      ? [{ href: "/answers", label: "My answers", icon: "answers" as const }]
      : []),
    ...(user.role === "admin"
      ? [
          { href: "/documents", label: "Documents", icon: "documents" as const },
          { href: "/company-data", label: "Company data", icon: "database" as const },
          { href: "/users", label: "Users", icon: "users" as const },
          { href: "/quality", label: "Quality", icon: "chart" as const },
        ]
      : []),
  ];

  const small = collapsed; // only icons on bigger screens
  const hideOnSmall = small ? "md:hidden" : "";
  const itemStyle = (active: boolean) =>
    `flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-slate-800 ${
      small ? "md:justify-center md:px-0" : ""
    } ${active ? "bg-slate-200 font-medium" : "hover:bg-slate-200/70"}`;

  return (
    <>
      {/* Top bar on small screens */}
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
        style={{ "--sidebar-width": `${width}px` } as React.CSSProperties}
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-200 bg-slate-50 transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0 md:transition-none ${
          small ? "md:w-16" : "md:w-[var(--sidebar-width)]"
        } ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div
          className={`flex items-center justify-between px-4 py-4 ${small ? "md:justify-center md:px-0" : ""}`}
        >
          <Link
            href="/"
            onClick={() => setOpen(false)}
            className={`text-xl font-semibold text-slate-900 ${hideOnSmall}`}
          >
            Hashing.AI
          </Link>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Open the sidebar" : "Close the sidebar"}
            title={collapsed ? "Open the sidebar" : "Close the sidebar"}
            className="hidden rounded-md p-1.5 text-slate-600 hover:bg-slate-200 md:block"
          >
            <Icon name="panel" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close the menu"
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-200 md:hidden"
          >
            <Icon name="close" />
          </button>
        </div>

        <nav className="space-y-1 px-2" aria-label="Main">
          <Link
            href="/"
            onClick={() => setOpen(false)}
            title="New chat"
            aria-current={pathname === "/" ? "page" : undefined}
            className={itemStyle(pathname === "/")}
          >
            <Icon name="plus" />
            <span className={hideOnSmall}>New chat</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setSearching(true);
            }}
            title="Search chats (Ctrl + K)"
            className={itemStyle(false)}
          >
            <Icon name="search" />
            <span className={`flex-1 ${hideOnSmall}`}>Search</span>
            <span className={`text-xs text-slate-500 ${small ? "md:hidden" : ""}`}>
              Ctrl K
            </span>
          </button>
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                title={link.label}
                aria-current={active ? "page" : undefined}
                className={`relative ${itemStyle(active)}`}
              >
                <Icon name={link.icon} />
                <span className={`flex-1 ${hideOnSmall}`}>{link.label}</span>
                {link.href === "/answers" && !!user.changed_answers && (
                  <span
                    className={`rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 ${
                      small ? "md:absolute md:right-1 md:top-0 md:px-1.5" : ""
                    }`}
                  >
                    {user.changed_answers}
                    <span className={hideOnSmall}> changed</span>
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className={`mt-4 min-h-0 flex-1 overflow-y-auto px-2 ${hideOnSmall}`}>
          <p className="px-3 pb-1 text-xs font-medium text-slate-500">Recents</p>
          {chats.length === 0 ? (
            <p className="px-3 py-1 text-sm text-slate-500">No chats yet.</p>
          ) : (
            <ul>
              {chats.map((chat) => {
                const href = `/chat/${chat.id}`;
                const active = pathname === href;
                return (
                  <li key={chat.id}>
                    <Link
                      href={href}
                      onClick={() => setOpen(false)}
                      title={chat.title}
                      aria-current={active ? "page" : undefined}
                      className={`block truncate rounded-lg px-3 py-1.5 text-sm text-slate-800 ${
                        active ? "bg-slate-200 font-medium" : "hover:bg-slate-200/70"
                      }`}
                    >
                      {chat.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {small && <div className="hidden flex-1 md:block" />}

        <div
          className={`flex items-center gap-3 border-t border-slate-200 px-4 py-4 ${
            small ? "md:flex-col md:px-0" : ""
          }`}
        >
          <span
            aria-hidden="true"
            title={user.name}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-900 text-sm font-medium text-white"
          >
            {user.name.charAt(0).toUpperCase()}
          </span>
          <div className={`min-w-0 flex-1 ${hideOnSmall}`}>
            <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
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

        {!collapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Change the sidebar width"
            aria-valuemin={MIN_WIDTH}
            aria-valuemax={MAX_WIDTH}
            aria-valuenow={width}
            tabIndex={0}
            title="Drag to change the width"
            onPointerDown={startResize}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") changeWidth(width - 20);
              if (event.key === "ArrowRight") changeWidth(width + 20);
            }}
            className="absolute inset-y-0 -right-1 hidden w-2 cursor-col-resize touch-none hover:bg-blue-300/50 focus:bg-blue-300/50 focus:outline-none md:block"
          />
        )}
      </aside>

      {searching && (
        <SearchDialog recentChats={chats} onClose={() => setSearching(false)} />
      )}
    </>
  );
}
