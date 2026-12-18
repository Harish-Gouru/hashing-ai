import type { User } from "@/lib/backend";
import Sidebar from "./sidebar";

/** The sidebar on the left and the page on the right. */
export default function AppShell({
  user,
  children,
}: {
  user: User;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-100 md:flex">
      <Sidebar user={user} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
