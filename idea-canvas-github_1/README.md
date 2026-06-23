# Idea Canvas

A Kanban-style task management app with an AI assistant called **Lumen**, built with React, Supabase, and TanStack Start.

## Features

- **Kanban Board** — Drag and drop tasks across columns (To Do, In Progress, Done)
- **Confetti on Done** — Celebratory confetti animation when a task is dropped into the Done column
- **Lumen AI Assistant** — Chat panel powered by AI that knows your board and helps you prioritize
- **Voice Input** — Speak your messages to Lumen using the mic button
- **Text-to-Speech** — Listen to Lumen's responses with the Listen button
- **Authentication** — Supabase-powered user auth
- **Persistent Chat History** — Conversations are saved per user

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React + TypeScript |
| Routing | TanStack Router + TanStack Start |
| Styling | Tailwind CSS + shadcn/ui |
| Backend | Supabase (Postgres + Auth) |
| AI | Vercel AI SDK |
| Voice | Web Speech API (STT) + TTS API |

## Project Structure

```
src/
  components/
    kanban/         # Board, columns, task cards, chat panel, sidebar
    ui/             # shadcn/ui component library
  hooks/            # Custom React hooks
  integrations/
    supabase/       # Supabase client, auth, types
    lovable/        # Lovable platform integration
  lib/              # Utility functions, AI gateway, TTS/voice hooks
  routes/           # File-based routing (TanStack Router)
    api/            # Server-side API routes (chat, TTS, STT)
    _authenticated/ # Protected routes (board)
    auth.tsx        # Login/signup page
    index.tsx       # Landing/redirect
supabase/
  migrations/       # Database schema migrations
  config.toml       # Supabase local config
```

## Getting Started

### Prerequisites
- Node.js 18+
- A Supabase project
- An OpenAI API key (for Lumen AI)

### Setup

1. Clone the repo:
```bash
git clone https://github.com/YOUR_USERNAME/idea-canvas.git
cd idea-canvas
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables — create a `.env` file:
```
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
OPENAI_API_KEY=your_openai_key
```

4. Run database migrations:
```bash
npx supabase db push
```

5. Start the development server:
```bash
npm run dev
```

## Notes

- The `.env` file is excluded from version control — never commit API keys to GitHub
- Built with [Lovable](https://lovable.dev) and exported for further development
