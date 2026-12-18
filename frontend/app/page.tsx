import { Suspense } from "react";
import type { User } from "@/lib/backend";
import { callBackend, getUser } from "@/lib/session";
import AskForm from "./ask-form";
import AppShell from "./app-shell";

async function UserList() {
  const res = await callBackend("/admin/users");
  if (!res.ok) return null;
  const users: User[] = await res.json();
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold text-slate-900">All users</h2>
      <p className="text-sm text-slate-600">Only admins can see this list.</p>
      <ul className="mt-3 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {users.map((user) => (
          <li key={user.id} className="flex justify-between gap-4 px-4 py-3">
            <span className="text-slate-900">{user.name}</span>
            <span className="text-slate-600">{user.role}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Dashboard() {
  const user = await getUser();
  return (
    <AppShell user={user}>
      <main className="mx-auto max-w-2xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-slate-900">
          Welcome, {user.name}
        </h1>
        <p className="mt-1 text-slate-600">
          {user.email} ({user.role})
        </p>
        <AskForm />
        {user.role === "admin" && <UserList />}
      </main>
    </AppShell>
  );
}

export default function Home() {
  return (
    <div className="min-h-screen bg-slate-100">
      <Suspense fallback={<p className="p-6 text-slate-600">Loading...</p>}>
        <Dashboard />
      </Suspense>
    </div>
  );
}
