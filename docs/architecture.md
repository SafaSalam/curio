# Architecture

## Principles

- **Offline first.** Each client holds the full lesson catalog, built at compile time from
  `content/articles`. It keeps its own state in local storage: SQLite on desktop and mobile,
  `localStorage` on the web. A network connection only adds sync.
- **One engine, three shells.** Assignment, scheduling, delivery planning and state merging live in
  shared packages. The apps are thin shells around `CurioStore`.
- **The server is authoritative when present.** With Supabase configured, the
  `assign_daily_readings` RPC chooses the day's lessons. Without it, clients run the same algorithm
  locally. The algorithm is deterministic, seeded by user and date, so both paths agree.

## Packages

| Package                | Responsibility                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| `@curio/types`         | Domain types (`Article`, `Assignment`, `Preferences`, …) and defaults                    |
| `@curio/design-tokens` | Tokens shared by Tailwind (web/desktop) and React Native                                 |
| `@curio/scheduling`    | IANA timezone maths, DST handling, assignment, delivery planning and catch-up            |
| `@curio/content`       | Front-matter schema, safe Markdown → block AST, catalog, SVG heroes, constellation graph |
| `@curio/database`      | `CurioStore` (state, outbox, sync), storage adapters, Supabase mapping                   |
| `@curio/ui`            | React components for web and desktop (`ArticleView`, `ScheduleFields`, …)                |
| `@curio/utils`         | Small, dependency-free helpers                                                           |

All packages are source-only (`main` → `src/index.ts`) and compiled by each app's bundler.

## Data flow

```
content/articles/*.md ──build──▶ catalog (JSON, bundled into every app)
                                   │
            ┌──────────────────────┼──────────────────────┐
            ▼                      ▼                      ▼
       web (Next.js)        desktop (Tauri)          mobile (Expo)
            │                      │                      │
            └──────── CurioStore ──┴──── CurioStore ──────┘
                        │  local storage + outbox
                        ▼
                 Supabase (Auth, Postgres + RLS, Edge Functions)
```

`CurioStore.sync()` **pushes** the outbox first, then **pulls** remote state. Progress merges by
taking the maximum, so it never goes backwards. A completion is permanent. Both rules are enforced
on the client and in a Postgres trigger.

## Desktop process model

- A Rust ticker thread emits `scheduler-tick` every 20 seconds. It compares wall-clock time with
  monotonic time to detect a wake from sleep and emits an extra tick when that happens.
- The **main window** owns the store and the scheduler. It stays alive, hidden, when the user closes
  it. The app only exits from **Quit** in the tray or in Settings.
- The **popup window** has no database access (see `capabilities/popup.json`). It receives state
  snapshots over Tauri events and sends back validated actions: `opened`, `progress`, `complete`,
  `save`, `reflect` and `open-in-main`.
- A single-instance plugin focuses the running copy. The autostart plugin launches Curio with
  `--hidden`.

## Mobile

- The notification plan is a pure function (`planNotifications`). `applyPlan` makes the OS schedule
  match the plan, using delivery keys as identifiers so it is idempotent.
- Tapping a notification opens `curio://read/<slug>`. Only that shape of URL is accepted.
- On the web export, `.web.ts` files swap SQLite for browser storage.
