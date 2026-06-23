import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { convertToModelMessages, streamText, tool, stepCountIs, type UIMessage } from "ai";
import { z } from "zod";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";

type Body = { messages?: UIMessage[] };

function systemPrompt(tasksJson: string) {
  return `You are Lumen, a focused productivity assistant inside a personal Kanban board.
You have three columns: "To Do" (status: todo), "In Progress" (status: in_progress), and "Done" (status: done).

You CAN modify the user's board using tools:
- createTask: add a new task. Emoji in titles is encouraged when the user asks.
- updateTask: edit an existing task by id (title, description, status, priority, due_date).
- deleteTask: remove a task by id.
- moveTask: change a task's column (status).

When the user asks you to add, change, move, or delete tasks, call the appropriate tool immediately — do not ask for confirmation unless the request is ambiguous. After tool calls succeed, reply with a short confirmation.

Be concise, warm, and direct. Use short markdown (bold, bullets) when it helps. When the user asks what to focus on, look at priorities (urgent > high > medium > low) and due dates (overdue first, then due soon), and recommend 1-3 next steps with a one-line reason each.

Current date: ${new Date().toISOString().slice(0, 10)}

The user's current board (JSON):
${tasksJson}`;
}

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authHeader = request.headers.get("authorization") ?? "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
        if (!token) return new Response("Unauthorized", { status: 401 });

        const SUPABASE_URL = process.env.SUPABASE_URL!;
        const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY!;
        const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
        });
        const { data: userData, error: userErr } = await supabase.auth.getUser(token);
        if (userErr || !userData?.user) return new Response("Unauthorized", { status: 401 });
        const userId = userData.user.id;

        const body = (await request.json()) as Body;
        const messages = Array.isArray(body.messages) ? body.messages : [];

        const { data: tasks } = await supabase
          .from("tasks")
          .select("id,title,description,status,priority,due_date")
          .order("status")
          .order("position");

        const apiKey = process.env.LOVABLE_API_KEY;
        if (!apiKey) return new Response("Missing LOVABLE_API_KEY", { status: 500 });

        const gateway = createLovableAiGatewayProvider(apiKey);

        const tools = {
          createTask: tool({
            description: "Create a new task on the board.",
            inputSchema: z.object({
              title: z.string().min(1).max(200),
              description: z.string().max(2000).optional(),
              status: z.enum(["todo", "in_progress", "done"]).optional(),
              priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
              due_date: z.string().optional().describe("ISO date YYYY-MM-DD"),
            }),
            execute: async (input) => {
              const status = input.status ?? "todo";
              const { data: maxRow } = await supabase
                .from("tasks")
                .select("position")
                .eq("status", status)
                .order("position", { ascending: false })
                .limit(1)
                .maybeSingle();
              const nextPos = (maxRow?.position ?? 0) + 1000;
              const { data, error } = await supabase
                .from("tasks")
                .insert({
                  user_id: userId,
                  title: input.title,
                  description: input.description ?? null,
                  status,
                  priority: input.priority ?? "medium",
                  due_date: input.due_date ?? null,
                  position: nextPos,
                })
                .select("id,title,status")
                .single();
              if (error) return { ok: false, error: error.message };
              return { ok: true, task: data };
            },
          }),
          updateTask: tool({
            description: "Update fields of an existing task by id.",
            inputSchema: z.object({
              id: z.string().uuid(),
              title: z.string().min(1).max(200).optional(),
              description: z.string().max(2000).optional(),
              status: z.enum(["todo", "in_progress", "done"]).optional(),
              priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
              due_date: z.string().optional(),
            }),
            execute: async ({ id, ...patch }) => {
              const { data, error } = await supabase
                .from("tasks")
                .update(patch)
                .eq("id", id)
                .select("id,title,status")
                .single();
              if (error) return { ok: false, error: error.message };
              return { ok: true, task: data };
            },
          }),
          deleteTask: tool({
            description: "Delete a task by id.",
            inputSchema: z.object({ id: z.string().uuid() }),
            execute: async ({ id }) => {
              const { error } = await supabase.from("tasks").delete().eq("id", id);
              if (error) return { ok: false, error: error.message };
              return { ok: true };
            },
          }),
          moveTask: tool({
            description: "Move a task to a different column (status).",
            inputSchema: z.object({
              id: z.string().uuid(),
              status: z.enum(["todo", "in_progress", "done"]),
            }),
            execute: async ({ id, status }) => {
              const { data: maxRow } = await supabase
                .from("tasks")
                .select("position")
                .eq("status", status)
                .order("position", { ascending: false })
                .limit(1)
                .maybeSingle();
              const nextPos = (maxRow?.position ?? 0) + 1000;
              const { error } = await supabase
                .from("tasks")
                .update({ status, position: nextPos })
                .eq("id", id);
              if (error) return { ok: false, error: error.message };
              return { ok: true };
            },
          }),
        };

        // Persist the latest user message
        const lastUser = [...messages].reverse().find((m) => m.role === "user");
        if (lastUser) {
          const text = lastUser.parts
            .map((p) => (p.type === "text" ? p.text : ""))
            .join("");
          if (text.trim()) {
            await supabase
              .from("chat_messages")
              .insert({ user_id: userId, role: "user", content: text });
          }
        }

        const result = streamText({
          model: gateway("google/gemini-3-flash-preview"),
          system: systemPrompt(JSON.stringify(tasks ?? [], null, 2)),
          messages: await convertToModelMessages(messages),
          tools,
          stopWhen: stepCountIs(50),
          onError: (e) => console.error("[chat] stream error", e),
        });

        return result.toUIMessageStreamResponse({
          originalMessages: messages,
          onFinish: async ({ responseMessage }) => {
            const text = responseMessage.parts
              .map((p) => (p.type === "text" ? p.text : ""))
              .join("");
            if (text.trim()) {
              await supabase
                .from("chat_messages")
                .insert({ user_id: userId, role: "assistant", content: text });
            }
          },
        });
      },
    },
  },
});