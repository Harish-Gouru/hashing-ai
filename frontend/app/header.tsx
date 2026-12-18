import Link from "next/link";
import type { User } from "@/lib/backend";
import { logout } from "./actions";

export default function Header({ user }: { user: User }) {
  return (
    <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
      <nav className="flex items-center gap-6">
        <Link href="/" className="text-lg font-semibold text-slate-900">
          Hashing.AI
        </Link>
        <Link
          href="/answers"
          className="text-sm text-slate-700 hover:text-slate-900 hover:underline"
        >
          My answers
          {!!user.changed_answers && (
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">
              {user.changed_answers} changed
            </span>
          )}
        </Link>
        {user.role === "admin" && (
          <Link
            href="/documents"
            className="text-sm text-slate-700 hover:text-slate-900 hover:underline"
          >
            Documents
          </Link>
        )}
      </nav>
      <form action={logout}>
        <button className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
          Log out
        </button>
      </form>
    </header>
  );
}
