"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { BACKEND_URL, COOKIE_NAME } from "@/lib/backend";
import { callBackend } from "@/lib/session";

export type LoginState = { email: string; error: string };

export async function login(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  let res: Response;
  try {
    res = await fetch(`${BACKEND_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: String(formData.get("password") ?? ""),
      }),
      cache: "no-store",
    });
  } catch {
    return { email, error: "The backend is not running. Try again in a moment." };
  }

  if (res.status === 401) return { email, error: "Wrong email or password." };
  if (!res.ok) return { email, error: "Something went wrong. Please try again." };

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

const NOT_RUNNING = "The backend is not running. Try again in a moment.";
const UNKNOWN_ERROR = "Something went wrong. Please try again.";

export type Source =
  | {
      type: "document";
      file_name: string;
      page_number: number;
      content: string;
    }
  | {
      type: "database";
      sql: string;
      columns: string[];
      rows: string[][];
      more_rows: boolean;
    };

export type AskState = {
  question: string;
  answer: string;
  sources: Source[];
  error: string;
};

export async function ask(
  _previous: AskState,
  formData: FormData,
): Promise<AskState> {
  const question = String(formData.get("question") ?? "").trim();
  const empty = { question, answer: "", sources: [] };
  let res: Response;
  try {
    res = await callBackend("/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
  } catch (error) {
    unstable_rethrow(error); // let the redirect to the login page work
    return { ...empty, error: NOT_RUNNING };
  }

  if (res.status === 422) {
    return { ...empty, error: "Write a question with 3 to 500 characters." };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const message = res.status === 503 ? data?.detail : null;
    return { ...empty, error: message ?? UNKNOWN_ERROR };
  }
  return { question, answer: data.answer, sources: data.sources, error: "" };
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
    const canShow = [400, 403, 409, 503].includes(res.status);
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

async function adminRequest(path: string, init: RequestInit) {
  let res: Response;
  try {
    res = await callBackend(path, init);
  } catch (error) {
    unstable_rethrow(error); // let the redirect to the login page work
    return { data: null, error: NOT_RUNNING };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const canShow = [400, 403, 404, 503].includes(res.status);
    return { data: null, error: (canShow && data?.detail) || UNKNOWN_ERROR };
  }
  revalidatePath("/documents");
  return { data, error: "" };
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
