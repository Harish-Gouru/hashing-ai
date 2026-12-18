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
  // The time is read only after the first try. Next.js does not allow reading
  // the time before a page has asked for live data, and most of the time the
  // first try works, so the time is not needed at all.
  let giveUpAt: number | null = null;
  while (true) {
    let res: Response | null = null;
    let failure: unknown = null;
    try {
      res = await fetch(`${BACKEND_URL}${path}`, { ...init, cache: "no-store" });
    } catch (error) {
      failure = error;
    }
    if (res && !isWakingUp(res)) return res;
    giveUpAt ??= Date.now() + WAKE_UP_SECONDS * 1000;
    if (Date.now() > giveUpAt) {
      if (res) return res;
      throw failure;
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
