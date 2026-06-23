import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Calendar, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import type { Task } from "@/lib/tasks.functions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const PRIORITY_STYLES: Record<Task["priority"], { label: string; cls: string }> = {
  low: { label: "Low", cls: "bg-[color:var(--priority-low)] text-[color:var(--priority-low-foreground)]" },
  medium: { label: "Medium", cls: "bg-[color:var(--priority-medium)] text-[color:var(--priority-medium-foreground)]" },
  high: { label: "High", cls: "bg-[color:var(--priority-high)] text-[color:var(--priority-high-foreground)]" },
  urgent: { label: "Urgent", cls: "bg-[color:var(--priority-urgent)] text-[color:var(--priority-urgent-foreground)]" },
};

function formatDate(d: string) {
  const date = new Date(d + "T00:00:00");
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function isOverdue(d: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(d + "T00:00:00") < today;
}

export function TaskCard({
  task,
  onEdit,
  onDelete,
  dragging,
}: {
  task: Task;
  onEdit: () => void;
  onDelete: () => void;
  dragging?: boolean;
}) {
  const sortable = useSortable({ id: task.id });
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = sortable;
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  const p = PRIORITY_STYLES[task.priority];
  const overdue = task.due_date ? isOverdue(task.due_date) : false;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`group relative rounded-2xl bg-card p-4 shadow-[0_4px_18px_-8px_oklch(0.20_0.05_270/0.25)] border border-border/50 cursor-grab active:cursor-grabbing transition hover:-translate-y-0.5 hover:shadow-lg ${
        isDragging ? "opacity-30" : ""
      } ${dragging ? "rotate-2 shadow-2xl ring-2 ring-primary/30" : ""}`}
      onDoubleClick={onEdit}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-md ${p.cls}`}>{p.label}</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="opacity-0 group-hover:opacity-100 size-7 grid place-items-center rounded-md hover:bg-muted transition"
              aria-label="Task actions"
            >
              <MoreHorizontal className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}>
              <Pencil className="size-4 mr-2" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onDelete} className="text-destructive focus:text-destructive">
              <Trash2 className="size-4 mr-2" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <h3 className="font-bold leading-snug text-foreground">{task.title}</h3>
      {task.description && (
        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{task.description}</p>
      )}

      {task.due_date && (
        <div
          className={`mt-3 inline-flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-md ${
            overdue ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"
          }`}
        >
          <Calendar className="size-3.5" />
          {formatDate(task.due_date)}
          {overdue && " · overdue"}
        </div>
      )}
    </div>
  );
}