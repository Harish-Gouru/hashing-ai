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
