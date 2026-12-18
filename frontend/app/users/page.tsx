import { Suspense } from "react";
import { redirect } from "next/navigation";
import { callBackend, getUser } from "@/lib/session";
import AppShell from "../app-shell";
import UserRow, { type AppUser } from "./user-row";

async function Users() {
  const user = await getUser();
  if (user.role !== "admin") redirect("/");
  const res = await callBackend("/admin/users");
  if (!res.ok) throw new Error("The users could not be loaded.");
  const users: AppUser[] = await res.json();
  const guests = users.filter((item) => item.role === "guest").length;

  return (
    <AppShell user={user}>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-slate-900">Users</h1>
        <p className="mt-1 text-slate-600">
          People who create an account are guests: they can use the general chat
          only. To give a company employee access to company data, change their
          role to Employee.
        </p>
        {guests > 0 && (
          <p className="mt-3 inline-block rounded-full bg-amber-100 px-3 py-1 text-sm text-amber-900">
            {guests} {guests === 1 ? "guest" : "guests"}
          </p>
        )}
        <ul className="mt-6 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {users.map((item) => (
            <UserRow
              key={item.id}
              user={item}
              isMe={item.id === user.id}
              readOnly={Boolean(user.is_demo)}
            />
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
