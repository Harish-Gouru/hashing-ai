import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BACKEND_URL, COOKIE_NAME, type User } from "./backend";

/** Call the backend as the logged-in user. Sends them to login if needed. */
export async function callBackend(path: string, init: RequestInit = {}) {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) redirect("/login");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  const res = await fetch(`${BACKEND_URL}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });
  if (res.status === 401) redirect("/login");
  return res;
}

export async function getUser(): Promise<User> {
  const res = await callBackend("/me");
  if (!res.ok) throw new Error("The backend could not load your account.");
  return res.json();
}
