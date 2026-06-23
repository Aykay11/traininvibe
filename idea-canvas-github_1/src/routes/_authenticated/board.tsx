import { createFileRoute } from "@tanstack/react-router";
import { KanbanApp } from "@/components/kanban/kanban-app";

export const Route = createFileRoute("/_authenticated/board")({
  head: () => ({ meta: [{ title: "Lumen Board" }] }),
  component: KanbanApp,
});