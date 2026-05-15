# SmartRoster (schedule-pro)

An intelligent shift scheduling system with automatic conflict resolution.

## Language & Style

- Respond in **Chinese**
- Code comments in English
- Follow existing code patterns strictly

## Tech Stack

| Layer | Tech |
|-------|------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript (strict mode) |
| Styling | TailwindCSS 3 + tailwind-merge + clsx |
| UI | shadcn/ui (install components on demand) |
| Icons | Lucide React |
| ORM | Drizzle ORM + drizzle-kit |
| Database | SQLite via @libsql/client |
| Auth | Self-implemented JWT (Web Crypto HMAC-SHA256, NOT NextAuth) |
| Password | bcryptjs |

## Project Structure

```
src/
  app/              — Next.js App Router pages + API routes
    api/            — REST endpoints (auth, schedule, users, templates, etc.)
    admin/          — Admin pages (schedule, stats, templates, users)
    dashboard/      — User dashboard
  components/ui/    — shadcn/ui components
  db/
    index.ts        — Database connection
    schema.ts       — Drizzle schema (single source of truth for DB)
  lib/
    auth.ts         — JWT auth utilities
    schedule-algorithm.ts — Core scheduling algorithm
    api.ts          — Client-side API helpers
    utils.ts        — cn() and shared utilities
drizzle/            — Migration files
data/               — SQLite database files
```

## Key Commands

```bash
npm run dev              # Dev server
npm run build            # Production build
npm run db:generate      # Generate migrations from schema changes
npm run db:migrate       # Apply migrations
npm run db:studio        # Drizzle Studio (DB browser)
```

## Implementation Guide

Read `IMPLEMENTATION.md` for full technical spec. Read `项目介绍.md` for product requirements.

## Rules

1. Schema changes go in `src/db/schema.ts`, then run `npm run db:generate`
2. API routes follow REST conventions in `src/app/api/`
3. Use `cn()` from `src/lib/utils.ts` for conditional classNames
4. Never install NextAuth — auth is self-implemented
5. Always test with `npm run build` before reporting completion
