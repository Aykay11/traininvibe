import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  closestCorners,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { toast } from "sonner";
import {
  listTasks,
  createTask,
  updateTask,
  deleteTask,
  moveTask,
  type Task,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/tasks.functions";
import { supabase } from "@/integrations/supabase/client";
import { Sidebar } from "./sidebar";
import { Column } from "./column";
import { TaskCard } from "./task-card";
import { TaskDialog } from "./task-dialog";
import { ChatPanel } from "./chat-panel";
import { Button } from "@/components/ui/button";
import { Sparkles, Plus, MessageCircle } from "lucide-react";

export type DraftTask = {
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
};

export function KanbanApp() {
  const navigate = useNavigate();
  const qc = useQueryClient();

  const listFn = useServerFn(listTasks);
  const createFn = useServerFn(createTask);
  const updateFn = useServerFn(updateTask);
  const deleteFn = useServerFn(deleteTask);
  const moveFn = useServerFn(moveTask);

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ["tasks"],
    queryFn: () => listFn(),
  });

  const [chatOpen, setChatOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [defaultStatus, setDefaultStatus] = useState<TaskStatus>("todo");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserEmail(data.user?.email ?? null));
  }, []);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const todo = tasks.filter((t) => t.status === "todo").sort((a, b) => a.position - b.position);
  const inProg = tasks
    .filter((t) => t.status === "in_progress")
    .sort((a, b) => a.position - b.position);
  const done = tasks
    .filter((t) => t.status === "done")
    .sort((a, b) => a.position - b.position);

  const fireConfetti = useCallback(() => {
    if (typeof window === "undefined") return;
    void import("canvas-confetti").then(({ default: confetti }) => {
      const base = {
        spread: 70,
        startVelocity: 45,
        ticks: 200,
        gravity: 0.9,
        scalar: 1.1,
        colors: ["#7c3aed", "#22c55e", "#f59e0b", "#ec4899", "#06b6d4", "#fde047"],
      };
      confetti({ ...base, particleCount: 80, origin: { x: 0.5, y: 0.5 } });
      setTimeout(() => confetti({ ...base, particleCount: 50, angle: 60, origin: { x: 0.1, y: 0.7 } }), 120);
      setTimeout(() => confetti({ ...base, particleCount: 50, angle: 120, origin: { x: 0.9, y: 0.7 } }), 220);
    });
  }, []);

  const createMut = useMutation({
    mutationFn: (d: DraftTask) => createFn({ data: d }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      toast.success("Task added");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const updateMut = useMutation({
    mutationFn: (d: DraftTask & { id: string }) => updateFn({ data: d }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["tasks"] });
      toast.success("Task updated");
    },
    onError: (e) => toast.error((e as Error).message),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ["tasks"] });
      const prev = qc.getQueryData<Task[]>(["tasks"]);
      qc.setQueryData<Task[]>(["tasks"], (old) => (old ?? []).filter((t) => t.id !== id));
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(["tasks"], ctx.prev);
      toast.error("Failed to delete");
    },
    onSuccess: () => toast.success("Task deleted"),
  });

  function openNew(status: TaskStatus) {
    setEditing(null);
    setDefaultStatus(status);
    setDialogOpen(true);
  }
  function openEdit(task: Task) {
    setEditing(task);
    setDialogOpen(true);
  }

  function handleSubmit(draft: DraftTask) {
    if (editing) updateMut.mutate({ ...draft, id: editing.id });
    else createMut.mutate(draft);
    setDialogOpen(false);
  }

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;
    const activeTask = tasks.find((t) => t.id === active.id);
    if (!activeTask) return;

    const overId = String(over.id);
    const overTask = tasks.find((t) => t.id === overId);
    const targetStatus: TaskStatus =
      overId === "col:todo" || overId === "col:in_progress" || overId === "col:done"
        ? (overId.split(":")[1] as TaskStatus)
        : overTask?.status ?? activeTask.status;

    const sourceList =
      targetStatus === "todo" ? todo : targetStatus === "in_progress" ? inProg : done;
    const list = sourceList.filter((t) => t.id !== active.id);
    let insertIndex = list.length;
    if (overTask && overTask.status === targetStatus) {
      insertIndex = list.findIndex((t) => t.id === overTask.id);
      if (insertIndex < 0) insertIndex = list.length;
    }

    const before = list[insertIndex - 1]?.position;
    const after = list[insertIndex]?.position;
    const newPos =
      before !== undefined && after !== undefined
        ? (before + after) / 2
        : after !== undefined
          ? after - 1000
          : before !== undefined
            ? before + 1000
            : 1000;

    // optimistic
    qc.setQueryData<Task[]>(["tasks"], (old) =>
      (old ?? []).map((t) =>
        t.id === active.id ? { ...t, status: targetStatus, position: newPos } : t,
      ),
    );
    if (targetStatus === "done" && activeTask.status !== "done") {
      fireConfetti();
      toast.success("Nice — task complete! 🎉");
    }
    moveFn({ data: { id: activeTask.id, status: targetStatus, position: newPos } }).catch((err) => {
      toast.error((err as Error).message);
      qc.invalidateQueries({ queryKey: ["tasks"] });
    });
  }

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const activeTask = activeId ? tasks.find((t) => t.id === activeId) ?? null : null;

  return (
    <div className="min-h-screen p-3 sm:p-5">
      <div className="flex h-[calc(100vh-1.5rem)] sm:h-[calc(100vh-2.5rem)] rounded-[28px] overflow-hidden bg-card shadow-[0_30px_120px_-30px_oklch(0.20_0.10_280/0.55)]">
        <Sidebar
          userEmail={userEmail}
          tasksCount={tasks.length}
          onNewTask={() => openNew("todo")}
          onOpenChat={() => setChatOpen(true)}
          onSignOut={signOut}
        />

        <main className="flex-1 flex flex-col min-w-0 bg-card">
          <header className="flex items-center justify-between px-8 py-6 border-b border-border/60">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2">
                Kanban Dashboard <span className="text-2xl">✨</span>
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {tasks.length} task{tasks.length === 1 ? "" : "s"} · keep moving
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" className="rounded-full gap-2" onClick={() => setChatOpen(true)}>
                <Sparkles className="size-4" /> Ask Lumen
              </Button>
              <Button className="rounded-full gap-2 shadow-md" onClick={() => openNew("todo")}>
                <Plus className="size-4" /> New task
              </Button>
            </div>
          </header>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
          >
            <div className="flex-1 overflow-auto px-8 py-6">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 max-w-7xl mx-auto">
                <Column
                  id="col:todo"
                  title="To Do"
                  accent="todo"
                  count={todo.length}
                  onAdd={() => openNew("todo")}
                  emptyLabel="Nothing here yet. Add your first task."
                  loading={isLoading}
                >
                  <SortableContext items={todo.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                    {todo.map((t) => (
                      <TaskCard key={t.id} task={t} onEdit={() => openEdit(t)} onDelete={() => deleteMut.mutate(t.id)} />
                    ))}
                  </SortableContext>
                </Column>

                <Column
                  id="col:in_progress"
                  title="In Progress"
                  accent="progress"
                  count={inProg.length}
                  onAdd={() => openNew("in_progress")}
                  emptyLabel="Drag a task here when you start working on it."
                  loading={isLoading}
                >
                  <SortableContext items={inProg.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                    {inProg.map((t) => (
                      <TaskCard key={t.id} task={t} onEdit={() => openEdit(t)} onDelete={() => deleteMut.mutate(t.id)} />
                    ))}
                  </SortableContext>
                </Column>

                <Column
                  id="col:done"
                  title="Done"
                  accent="done"
                  count={done.length}
                  onAdd={() => openNew("done")}
                  emptyLabel="Drop a task here to celebrate. 🎉"
                  loading={isLoading}
                >
                  <SortableContext items={done.map((t) => t.id)} strategy={verticalListSortingStrategy}>
                    {done.map((t) => (
                      <TaskCard key={t.id} task={t} onEdit={() => openEdit(t)} onDelete={() => deleteMut.mutate(t.id)} />
                    ))}
                  </SortableContext>
                </Column>
              </div>
            </div>

            <DragOverlay>
              {activeTask ? <TaskCard task={activeTask} dragging onEdit={() => {}} onDelete={() => {}} /> : null}
            </DragOverlay>
          </DndContext>
        </main>

        <ChatPanel open={chatOpen} onClose={() => setChatOpen(false)} />
      </div>

      <TaskDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        initial={editing}
        defaultStatus={defaultStatus}
        onSubmit={handleSubmit}
      />

      <button
        className="md:hidden fixed bottom-5 right-5 size-14 rounded-full bg-primary text-primary-foreground grid place-items-center shadow-2xl"
        onClick={() => setChatOpen(true)}
        aria-label="Open chat"
      >
        <MessageCircle className="size-6" />
      </button>
    </div>
  );
}