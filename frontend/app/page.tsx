import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BACKEND_URL, COOKIE_NAME, type User } from "@/lib/backend";
import { logout } from "./actions";
import AskForm from "./ask-form";

async function callBackend(path: string, token: string) {
  return fetch(`${BACKEND_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
}

async function UserList({ token }: { token: string }) {
  const res = await callBackend("/admin/users", token);
  if (!res.ok) return null;
  const users: User[] = await res.json();
  return (
    <section className="mt-8">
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
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) redirect("/login");

  const res = await callBackend("/me", token);
  if (res.status === 401) redirect("/login");
  if (!res.ok) throw new Error("The backend could not load your account.");
  const user: User = await res.json();

  return (
    <>
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
        <span className="text-lg font-semibold text-slate-900">Hashing.AI</span>
        <form action={logout}>
          <button className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
            Log out
          </button>
        </form>
      </header>
      <main className="mx-auto max-w-2xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-slate-900">
          Welcome, {user.name}
        </h1>
        <p className="mt-1 text-slate-600">
          {user.email} ({user.role})
        </p>
        <AskForm />
        {user.role === "admin" && <UserList token={token} />}
      </main>
    </>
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
