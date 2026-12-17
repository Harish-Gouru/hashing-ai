"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BACKEND_URL, COOKIE_NAME } from "@/lib/backend";

export type LoginState = { error: string };

export async function login(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  let res: Response;
  try {
    res = await fetch(`${BACKEND_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: String(formData.get("email") ?? ""),
        password: String(formData.get("password") ?? ""),
      }),
      cache: "no-store",
    });
  } catch {
    return { error: "The backend is not running. Try again in a moment." };
  }

  if (res.status === 401) return { error: "Wrong email or password." };
  if (!res.ok) return { error: "Something went wrong. Please try again." };

  const { token } = await res.json();
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true, // JavaScript in the browser cannot read it
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
  redirect("/");
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
  redirect("/login");
}
