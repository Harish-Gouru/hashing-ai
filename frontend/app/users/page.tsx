import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { User } from "@/lib/backend";
import { callBackend, getUser } from "@/lib/session";
import AppShell from "../app-shell";

async function Users() {
  const user = await getUser();
  if (user.role !== "admin") redirect("/");
  const res = await callBackend("/admin/users");
  if (!res.ok) throw new Error("The users could not be loaded.");
  const users: User[] = await res.json();

  return (
    <AppShell user={user}>
      <main className="mx-auto max-w-2xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-slate-900">Users</h1>
        <p className="mt-1 text-slate-600">Only admins can see this list.</p>
        <ul className="mt-6 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {users.map((item) => (
            <li key={item.id} className="flex justify-between gap-4 px-4 py-3">
              <span className="min-w-0">
                <span className="block text-slate-900">{item.name}</span>
                <span className="block truncate text-sm text-slate-600">
                  {item.email}
                </span>
              </span>
              <span className="shrink-0 text-slate-600">{item.role}</span>
            </li>
          ))}
        </ul>
      </main>
    </AppShell>
  );
}

export default function UsersPage() {
  return (
    <Suspense fallback={<p className="p-6 text-slate-600">Loading...</p>}>
      <Users />
    </Suspense>
  );
}
