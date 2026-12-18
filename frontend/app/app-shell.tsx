import { cookies } from "next/headers";
import type { User } from "@/lib/backend";
import { callBackend } from "@/lib/session";
import type { ChatSummary } from "./chat/types";
import Sidebar, { MAX_WIDTH, MIN_WIDTH } from "./sidebar";

/** The sidebar on the left and the page on the right. */
export default async function AppShell({
  user,
  children,
}: {
  user: User;
  children: React.ReactNode;
}) {
  const [res, cookieStore] = await Promise.all([callBackend("/chats"), cookies()]);
  const chats: ChatSummary[] = res.ok ? await res.json() : [];
  // The sidebar size is saved in cookies, so the page opens the same way.
  const savedWidth = Number(cookieStore.get("sidebar_width")?.value) || 260;
  const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, savedWidth));
  const collapsed = cookieStore.get("sidebar_collapsed")?.value === "1";

  return (
    <div className="min-h-screen bg-slate-100 md:flex">
      <Sidebar
        user={user}
        chats={chats}
        startCollapsed={collapsed}
        startWidth={width}
      />
      <div className="min-w-0 flex-1">
        {user.is_demo && (
          <p className="border-b border-amber-200 bg-amber-50 px-6 py-2 text-center text-sm text-amber-900">
            You are using a shared demo account. Other visitors may see your chats,
            so do not type private information.
            {user.role === "admin" && " Admin pages are view-only."}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}
