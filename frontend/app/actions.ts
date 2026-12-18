"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { backendIsAwake, COOKIE_NAME, fetchBackend } from "@/lib/backend";
import { callBackend } from "@/lib/session";
import type { ChatSummary } from "./chat/types";

export type LoginState = { email: string; error: string };

export async function login(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  let res: Response;
  try {
    res = await fetchBackend("/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: String(formData.get("password") ?? ""),
      }),
    });
  } catch {
    return { email, error: "The backend is not running. Try again in a moment." };
  }

  if (res.status === 401) return { email, error: "Wrong email or password." };
  if (res.status === 429) {
    return { email, error: "Too many login tries. Please wait one minute." };
  }
  if (!res.ok) return { email, error: "Something went wrong. Please try again." };

  const { token } = await res.json();
  await saveSession(token);
  redirect("/");
}

async function saveSession(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true, // JavaScript in the browser cannot read it
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export type DemoState = { error: string };

export async function demoLogin(account: "employee" | "admin"): Promise<DemoState> {
  let res: Response;
  try {
    res = await fetchBackend("/demo-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ account: account === "admin" ? "admin" : "employee" }),
    });
  } catch {
    return { error: "The backend is not running. Try again in a moment." };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.token) {
    const canShow = [404, 429].includes(res.status);
    return { error: (canShow && data?.detail) || "Something went wrong. Please try again." };
  }
  await saveSession(data.token);
  redirect("/");
}

export type RegisterState = { name: string; email: string; error: string };

export async function register(
  _previous: RegisterState,
  formData: FormData,
): Promise<RegisterState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const keep = { name, email };
  if (password.length < 8) {
    return { ...keep, error: "Use a password with at least 8 characters." };
  }
  if (password !== String(formData.get("confirm") ?? "")) {
    return { ...keep, error: "The two passwords do not match." };
  }
  let res: Response;
  try {
    res = await fetchBackend("/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });
  } catch {
    return { ...keep, error: "The backend is not running. Try again in a moment." };
  }
  const data = await res.json().catch(() => null);
  if (res.status === 422) {
    return { ...keep, error: "Please check your name, email and password." };
  }
  if (!res.ok || !data?.token) {
    const canShow = [400, 409, 429].includes(res.status);
    return {
      ...keep,
      error: (canShow && data?.detail) || "Something went wrong. Please try again.",
    };
  }
  await saveSession(data.token);
  redirect("/");
}

/** Used by the login page to wake up the backend and show its state. */
export async function checkBackend(): Promise<boolean> {
  return backendIsAwake();
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
  redirect("/login");
}

const NOT_RUNNING = "The backend is not running. Try again in a moment.";
const UNKNOWN_ERROR = "Something went wrong. Please try again.";

/** Call the backend and return its JSON, or a message that is safe to show. */
async function sendJson(path: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await callBackend(path, init);
  } catch (error) {
    unstable_rethrow(error); // let the redirect to the login page work
    return { data: null, error: NOT_RUNNING, status: 0 };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const canShow = [400, 403, 404, 409, 429, 503].includes(res.status);
    return {
      data: null,
      error: (canShow && data?.detail) || UNKNOWN_ERROR,
      status: res.status,
    };
  }
  return { data, error: "", status: res.status };
}

function jsonBody(body: unknown): RequestInit {
  return {
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export type SendState = { question: string; error: string };

export async function sendMessage(
  chatId: number | null,
  _previous: SendState,
  formData: FormData,
): Promise<SendState> {
  const question = String(formData.get("question") ?? "").trim();
  const chosen = String(formData.get("mode") ?? "auto");
  const mode = ["auto", "company", "general"].includes(chosen) ? chosen : "auto";
  const { data, error, status } = await sendJson("/chats/ask", {
    method: "POST",
    ...jsonBody({ question, chat_id: chatId, mode }),
  });
  if (status === 422) {
    return { question, error: "Write a question with 3 to 500 characters." };
  }
  if (error) return { question, error };
  revalidatePath("/", "layout"); // update the chat and the recent chats
  if (chatId === null) redirect(`/chat/${Number(data.chat_id)}`);
  return { question: "", error: "" };
}

export async function searchChats(search: string): Promise<ChatSummary[]> {
  const params = new URLSearchParams({ search: search.slice(0, 100) });
  const { data } = await sendJson(`/chats?${params}`);
  return data ?? [];
}

export async function renameChat(chatId: number, formData: FormData) {
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return { error: "Please write a name." };
  const { error } = await sendJson(`/chats/${Number(chatId)}`, {
    method: "PATCH",
    ...jsonBody({ title: title.slice(0, 100) }),
  });
  if (!error) revalidatePath("/", "layout");
  return { error };
}

export async function deleteChat(chatId: number) {
  const { error } = await sendJson(`/chats/${Number(chatId)}`, {
    method: "DELETE",
  });
  if (error) return { error };
  revalidatePath("/", "layout");
  redirect("/");
}

export async function shareChat(chatId: number) {
  const { data, error } = await sendJson(`/chats/${Number(chatId)}/share`, {
    method: "POST",
  });
  return { token: (data?.share_token as string | undefined) ?? null, error };
}

export async function stopSharing(chatId: number) {
  const { error } = await sendJson(`/chats/${Number(chatId)}/share`, {
    method: "DELETE",
  });
  return { error };
}

export async function setFeedback(messageId: number, value: -1 | 0 | 1) {
  const { error } = await sendJson(`/messages/${Number(messageId)}/feedback`, {
    method: "PUT",
    ...jsonBody({ value }),
  });
  return { error };
}

export type UploadState = { message: string; error: string };

export async function uploadDocument(
  _previous: UploadState,
  formData: FormData,
): Promise<UploadState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { message: "", error: "Please choose a PDF file." };
  }
  const body = new FormData();
  body.set("file", file, file.name);
  body.set("access_role", String(formData.get("access_role")));

  let res: Response;
  try {
    res = await callBackend("/admin/documents", { method: "POST", body });
  } catch (error) {
    unstable_rethrow(error); // let the redirect to the login page work
    return { message: "", error: NOT_RUNNING };
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const canShow = [400, 403, 409, 429, 503].includes(res.status);
    return { message: "", error: (canShow && data?.detail) || UNKNOWN_ERROR };
  }
  revalidatePath("/documents");
  const messages: Record<string, string> = {
    new: "was added.",
    updated: "was updated to a new version.",
    "no change": "is already up to date.",
  };
  return { message: `${data.file_name} ${messages[data.result]}`, error: "" };
}

export type CheckState = { message: string; error: string };

export async function checkAnswers(): Promise<CheckState> {
  let res: Response;
  try {
    res = await callBackend("/answers/check", { method: "POST" });
  } catch (error) {
    unstable_rethrow(error); // let the redirect to the login page work
    return { message: "", error: NOT_RUNNING };
  }
  if (res.status === 429) {
    const data = await res.json().catch(() => null);
    return { message: "", error: data?.detail || UNKNOWN_ERROR };
  }
  if (!res.ok) return { message: "", error: UNKNOWN_ERROR };
  revalidatePath("/answers");
  return { message: "All answers were checked.", error: "" };
}

export async function markAsSeen(answerId: number) {
  await callBackend(`/answers/${Number(answerId)}/seen`, { method: "POST" });
  revalidatePath("/answers");
}

export async function removeAnswer(answerId: number) {
  await callBackend(`/answers/${Number(answerId)}`, { method: "DELETE" });
  revalidatePath("/answers");
}

export type RowState = { message: string; error: string };

async function adminRequest(
  path: string,
  init: RequestInit,
  pageToRefresh = "/documents",
) {
  let res: Response;
  try {
    res = await callBackend(path, init);
  } catch (error) {
    unstable_rethrow(error); // let the redirect to the login page work
    return { data: null, error: NOT_RUNNING };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const canShow = [400, 403, 404, 429, 503].includes(res.status);
    return { data: null, error: (canShow && data?.detail) || UNKNOWN_ERROR };
  }
  revalidatePath(pageToRefresh);
  return { data, error: "" };
}

// ---------- Users (admins only) ----------

export async function changeUserRole(userId: number, role: string): Promise<RowState> {
  if (!["guest", "employee", "admin"].includes(role)) {
    return { message: "", error: "Choose a role from the list." };
  }
  const { error } = await adminRequest(
    `/admin/users/${Number(userId)}`,
    { method: "PATCH", ...jsonBody({ role }) },
    "/users",
  );
  if (error) return { message: "", error };
  return { message: `Role changed to ${role}.`, error: "" };
}

export async function deleteUser(userId: number): Promise<RowState> {
  const { error } = await adminRequest(
    `/admin/users/${Number(userId)}`,
    { method: "DELETE" },
    "/users",
  );
  return { message: error ? "" : "User deleted.", error };
}

// ---------- Company data (admins only) ----------

const COMPANY_TABLES = ["employees", "projects", "timesheets", "sales"];

export async function saveCompanyRow(
  table: string,
  rowId: number | null,
  formData: FormData,
): Promise<RowState> {
  if (!COMPANY_TABLES.includes(table)) return { message: "", error: UNKNOWN_ERROR };
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string") values[key] = value.slice(0, 200);
  }
  const path =
    rowId === null
      ? `/admin/company/${table}`
      : `/admin/company/${table}/${Number(rowId)}`;
  const { error } = await adminRequest(
    path,
    { method: rowId === null ? "POST" : "PUT", ...jsonBody(values) },
    "/company-data",
  );
  if (error) return { message: "", error };
  return { message: rowId === null ? "Row added." : "Row saved.", error: "" };
}

export async function deleteCompanyRow(table: string, rowId: number): Promise<RowState> {
  if (!COMPANY_TABLES.includes(table)) return { message: "", error: UNKNOWN_ERROR };
  const { error } = await adminRequest(
    `/admin/company/${table}/${Number(rowId)}`,
    { method: "DELETE" },
    "/company-data",
  );
  return { message: error ? "" : "Row deleted.", error };
}

export async function changeAccess(
  documentId: number,
  formData: FormData,
): Promise<RowState> {
  const accessRole = String(formData.get("access_role"));
  const { data, error } = await adminRequest(
    `/admin/documents/${Number(documentId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_role: accessRole }),
    },
  );
  if (error) return { message: "", error };
  const who = data.access_role === "admin" ? "admins only" : "everyone";
  return { message: `${data.file_name} is now for ${who}.`, error: "" };
}

export async function replaceFile(
  documentId: number,
  formData: FormData,
): Promise<RowState> {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { message: "", error: "Please choose a PDF file." };
  }
  const body = new FormData();
  body.set("file", file, file.name);
  const { data, error } = await adminRequest(
    `/admin/documents/${Number(documentId)}/file`,
    { method: "PUT", body },
  );
  if (error) return { message: "", error };
  const messages: Record<string, string> = {
    updated: "was updated to a new version.",
    "no change": "did not change. It is the same file.",
  };
  return { message: `${data.file_name} ${messages[data.result]}`, error: "" };
}

export async function deleteDocument(documentId: number): Promise<RowState> {
  const { error } = await adminRequest(`/admin/documents/${Number(documentId)}`, {
    method: "DELETE",
  });
  return { message: "", error };
}
