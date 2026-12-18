import "server-only";

export const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";
export const COOKIE_NAME = "hashing_session";

export type User = {
  id: number;
  name: string;
  email: string;
  // guest: registered themselves, general chat only. employee and admin: company data too.
  role: "guest" | "employee" | "admin";
  changed_answers?: number;
  /** A shared demo account: visitors can look at everything but change nothing. */
  is_demo?: boolean;
};

const WAKE_UP_SECONDS = 90;

/** True when the answer came from the host while the backend is starting. */
function isWakingUp(res: Response) {
  // Our backend always answers with JSON (or plain text for a crash).
  // A free host shows an HTML "starting" page while the server wakes up.
  return (res.headers.get("content-type") ?? "").includes("text/html");
}

/**
 * Call the backend. On a free host the backend sleeps when nobody uses it,
 * so keep trying for up to 90 seconds while it wakes up.
 * A request is sent again only if the backend never got it.
 */
export async function fetchBackend(path: string, init: RequestInit = {}) {
  const giveUpAt = Date.now() + WAKE_UP_SECONDS * 1000;
  while (true) {
    try {
      const res = await fetch(`${BACKEND_URL}${path}`, { ...init, cache: "no-store" });
      if (!isWakingUp(res) || Date.now() > giveUpAt) return res;
    } catch (error) {
      if (Date.now() > giveUpAt) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

/** Ask once, quickly, if the backend is awake. Asking also wakes it up. */
export async function backendIsAwake() {
  try {
    const res = await fetch(`${BACKEND_URL}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json();
    return data?.status === "ok" && data?.database === "ok";
  } catch {
    return false;
  }
}
