import { useDroppable } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";

export function Column({
  id,
  title,
  accent,
  count,
  onAdd,
  emptyLabel,
  loading,
  children,
}: {
  id: string;
  title: string;
  accent: "todo" | "progress" | "done";
  count: number;
  onAdd: () => void;
  emptyLabel: string;
  loading?: boolean;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const pillCls = {
    todo: "bg-[color:var(--column-todo)] text-white",
    progress: "bg-[color:var(--column-progress)] text-white",
    done: "bg-[color:var(--column-done)] text-white",
  }[accent];
  const surfaceCls = {
    todo: "col-surface-todo",
    progress: "col-surface-progress",
    done: "col-surface-done",
  }[accent];
  const stripCls = {
    todo: "col-strip-todo",
    progress: "col-strip-progress",
    done: "col-strip-done",
  }[accent];
  const dotCls = {
    todo: "bg-[color:var(--column-todo)]",
    progress: "bg-[color:var(--column-progress)]",
    done: "bg-[color:var(--column-done)]",
  }[accent];

  return (
    <section
      ref={setNodeRef}
      className={`relative flex flex-col rounded-3xl ${surfaceCls} p-4 pt-5 min-h-[60vh] overflow-hidden shadow-[0_8px_30px_-12px_oklch(0.30_0.10_280/0.35)] ring-1 ring-white/40 transition ${
        isOver ? "ring-2 ring-primary/60 scale-[1.01]" : ""
      }`}
    >
      <div className={`absolute inset-x-0 top-0 h-1.5 ${stripCls}`} />
      <header className="flex items-center justify-between px-2 py-2">
        <div className="flex items-center gap-2">
          <span className={`size-2 rounded-full ${dotCls} shadow-[0_0_0_3px_white]`} />
          <h2 className="text-base font-bold tracking-tight">{title}</h2>
          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${pillCls}`}>{count}</span>
        </div>
        <button
          onClick={onAdd}
          className="size-7 grid place-items-center rounded-full bg-white/90 text-foreground hover:bg-white shadow-sm transition"
          aria-label={`Add to ${title}`}
        >
          <Plus className="size-4" />
        </button>
      </header>

      <div className="flex-1 space-y-3 pt-2">
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-28 rounded-2xl bg-white/50 animate-pulse" />
            ))}
          </div>
        ) : count === 0 ? (
          <button
            onClick={onAdd}
            className="w-full rounded-2xl border-2 border-dashed border-white/70 bg-white/30 px-4 py-8 text-sm text-foreground/60 hover:border-primary/40 hover:bg-white/50 hover:text-foreground transition"
          >
            {emptyLabel}
          </button>
        ) : (
          children
        )}
      </div>
    </section>
  );
}