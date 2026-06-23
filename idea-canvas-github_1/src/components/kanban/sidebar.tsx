import { KanbanSquare, LayoutDashboard, Sparkles, Settings, LogOut, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Sidebar({
  userEmail,
  tasksCount,
  onNewTask,
  onOpenChat,
  onSignOut,
}: {
  userEmail: string | null;
  tasksCount: number;
  onNewTask: () => void;
  onOpenChat: () => void;
  onSignOut: () => void;
}) {
  const initials = (userEmail ?? "U")
    .split("@")[0]
    .split(/[.\-_ ]/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");

  return (
    <aside className="hidden md:flex w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground p-5">
      <div className="flex items-center gap-2.5 px-1 mb-6">
        <div className="size-9 rounded-xl bg-sidebar-primary text-sidebar-primary-foreground grid place-items-center font-bold">
          <KanbanSquare className="size-5" />
        </div>
        <div className="font-bold text-lg tracking-tight">Lumen</div>
      </div>

      <div className="relative mb-5">
        <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
        <input
          placeholder="Search"
          className="w-full bg-sidebar-accent/60 text-sidebar-foreground placeholder:text-sidebar-foreground/60 rounded-xl pl-9 pr-3 py-2.5 text-sm outline-none focus:bg-sidebar-accent transition"
        />
      </div>

      <nav className="space-y-1 text-sm">
        <NavItem icon={<LayoutDashboard className="size-4" />} label="Board" badge={String(tasksCount)} active />
        <NavItem icon={<Sparkles className="size-4" />} label="Ask Lumen" onClick={onOpenChat} />
        <NavItem icon={<Settings className="size-4" />} label="Settings" />
      </nav>

      <Button
        onClick={onNewTask}
        className="mt-5 w-full justify-start gap-2 bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90 rounded-xl"
      >
        <Plus className="size-4" /> New task
      </Button>

      <div className="mt-auto pt-5">
        <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-sidebar-accent/50">
          <div className="size-9 rounded-full bg-sidebar-primary text-sidebar-primary-foreground grid place-items-center text-sm font-bold">
            {initials || "U"}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold truncate">{userEmail?.split("@")[0] ?? "You"}</div>
            <div className="text-[11px] opacity-70 truncate">{userEmail}</div>
          </div>
          <button
            onClick={onSignOut}
            className="size-8 grid place-items-center rounded-lg hover:bg-sidebar-accent transition"
            aria-label="Sign out"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

function NavItem({
  icon,
  label,
  badge,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  badge?: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition ${
        active
          ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold"
          : "hover:bg-sidebar-accent/60"
      }`}
    >
      {icon}
      <span className="flex-1 text-left">{label}</span>
      {badge && (
        <span
          className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
            active ? "bg-sidebar text-sidebar-foreground" : "bg-sidebar-accent/70 text-sidebar-foreground"
          }`}
        >
          {badge}
        </span>
      )}
    </button>
  );
}