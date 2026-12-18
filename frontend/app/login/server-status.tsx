"use client";

import { useEffect, useState } from "react";
import { checkBackend } from "../actions";

/**
 * On the free plan the backend sleeps when nobody uses it.
 * This wakes it up as soon as the login page opens, and tells the user to wait.
 */
export default function ServerStatus() {
  const [state, setState] = useState<"checking" | "waking" | "ready">("checking");

  useEffect(() => {
    let stopped = false;
    async function check() {
      const awake = await checkBackend();
      if (stopped) return;
      if (awake) {
        setState("ready");
      } else {
        setState("waking");
        setTimeout(check, 5000);
      }
    }
    check();
    return () => {
      stopped = true;
    };
  }, []);

  if (state !== "waking") return null;
  return (
    <p
      role="status"
      className="mb-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900"
    >
      Waking up the server. This free server sleeps when nobody uses it, so this
      can take about one minute.
    </p>
  );
}
