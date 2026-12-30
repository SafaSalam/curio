# Curio

[![CI](https://github.com/SafaSalam/curio/actions/workflows/ci.yml/badge.svg)](https://github.com/SafaSalam/curio/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-blue)](LICENSE)
![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tauri](https://img.shields.io/badge/Tauri-24C8DB?logo=tauri&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-000020?logo=expo&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)

Two short lessons a day — one in the morning, one in the evening — on a topic you didn't choose.
Curio is a calm, editorial reading app for the web, desktop and phone. There is no feed to scroll and
no streaks to protect. The topics don't narrow to your interests. Every lesson is 2–5 minutes long,
cites its sources and ends with a question to think about.

| Today's lessons | The constellation, before the first lesson |
| --- | --- |
| ![Today's lessons](docs/screenshots/today.jpg) | ![The constellation, before the first lesson](docs/screenshots/constellation.jpg) |

| Web (Next.js)                                  | Desktop (Tauri)                            | Mobile (Expo)                          |
| ---------------------------------------------- | ------------------------------------------ | -------------------------------------- |
| Home, reader, library, constellation, settings | Tray app with a popup when a lesson is due | Notifications, offline reader and sync |

## Repository layout

```
apps/
  web/        Next.js 16 + Tailwind 4 — public site and full reader
  desktop/    Tauri 2 + React + Vite — tray app, popup delivery, SQLite
  mobile/     Expo (React Native) — local notifications, deep links, SQLite
packages/
  types/          Shared domain types and constants
  design-tokens/  Colour, type and spacing tokens (with a WCAG contrast test)
  utils/          Small shared helpers
  scheduling/     Timezones, DST, daily assignment engine, delivery planning
  content/        Markdown → safe block AST, catalog builder, generative heroes, constellation
  database/       Offline-first CurioStore, storage adapters, Supabase sync
  ui/             Shared React (web/desktop) components and stylesheet
content/articles/ 54 sourced lessons in Markdown, one folder per domain
supabase/         migrations, seed, Edge Functions, test auth stub
docs/             Architecture, scheduling, content, testing and security notes
```

## Getting started

Requirements: Node 22 (`.nvmrc`), pnpm 10, plus Rust and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for the desktop shell.

```bash
pnpm install
```

```bash
cp .env.example apps/web/.env.local
```

Every app runs **without Supabase** in guest mode: progress lives on the device. Fill in the
Supabase variables to turn on accounts and sync.

```bash
pnpm --filter @curio/web dev
```

```bash
pnpm --filter @curio/desktop tauri dev
```

```bash
pnpm --filter @curio/mobile start
```

### Installing the desktop app on Windows

The **Desktop installers** workflow builds `Curio_<version>_x64-setup.exe`. To get it, open the
repository's **Actions** tab, choose **Desktop installers** → **Run workflow**, and download the
`curio-windows-installer` artifact from the finished run. Pushing a `v*` tag attaches the installer
to a GitHub release instead.

The installer is not code-signed, so Windows SmartScreen shows "Windows protected your PC" the
first time: choose **More info → Run anyway**. Windows 11 and up-to-date Windows 10 include WebView2, which
Curio needs. If it is missing, the installer downloads it.

The desktop front end can also be opened in a browser with `pnpm --filter @curio/desktop dev`
(port 1420). There the tray, popup window and SQLite are replaced by in-browser fallbacks.

## Environment variables

See [`.env.example`](.env.example). Only the **anon** key goes into client apps. It is safe to
ship because every table is protected by row-level security.

| Variable                                                                            | Used by                                                |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`                         | web                                                    |
| `NEXT_PUBLIC_SITE_URL`                                                              | web (auth redirects, share links)                      |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SITE_URL`                      | desktop                                                |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_SITE_URL` | mobile                                                 |
| `SUPABASE_SERVICE_ROLE_KEY`                                                         | Edge Functions only — set by Supabase, never in an app |
| `CURIO_ALLOWED_ORIGINS`                                                             | `delete-account` function CORS                         |
| `CURIO_TEST_DATABASE_URL`                                                           | `scripts/test-db.sh`                                   |

## Supabase setup

1. Create a project and link it: `supabase link --project-ref <ref>`.
2. Apply the schema: `supabase db push`. This runs `supabase/migrations/*`: tables, RLS policies
   and the `assign_daily_readings` RPC.
3. Load the lesson library: `psql "$DATABASE_URL" -f supabase/seed/seed.sql`. Regenerate it after
   editing articles with `pnpm db:seed:sql`.
4. Deploy the account-deletion function and set its allowed origins:
   ```bash
   supabase functions deploy delete-account
   ```
   ```bash
   supabase secrets set CURIO_ALLOWED_ORIGINS=https://your-site.example
   ```
5. Under **Authentication → URL configuration**, add `<site>/auth/callback` and
   `<site>/auth/update-password` as redirect URLs.
6. Optional: enable the Google provider under **Authentication → Providers**. Google sign-in is
   only offered in the web app; desktop and mobile use email and password.

## Tests and checks

```bash
pnpm lint && pnpm typecheck && pnpm test
```

```bash
pnpm format:check
```

```bash
CURIO_TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/curio_test scripts/test-db.sh
```

```bash
cd supabase/functions/delete-account && deno test
```

```bash
cd apps/desktop/src-tauri && cargo test
```

CI (`.github/workflows/ci.yml`) runs all of the above. It also builds the web app and desktop
front end, and exports the Android bundle.

## What has and hasn't been verified

Read this before relying on a feature. The full matrix is in
[docs/testing.md](docs/testing.md).

- **Verified:**
  - Unit and integration tests in every package.
  - The database suite against Postgres 16, covering RLS, the assignment RPC, progress merging and
    account deletion.
  - The web production build, checked in desktop and mobile browsers.
  - The desktop app on Linux, run as the real Tauri binary under a virtual display: tray process,
    hide on close, single instance, popup at the scheduled time, no duplicate popup after restart,
    launch at login, and quit.
  - The mobile UI through Expo's web export, and an Android Hermes bundle export.
- **Not yet verified:**
  - Running against a hosted Supabase project.
  - Mobile notifications, SQLite and deep links on a real device or emulator.
  - macOS and Windows desktop builds.
  - Real sleep/wake recovery. Only the detection logic is unit-tested.
  - Clicking the tray menu.

## Documentation

- [Architecture](docs/architecture.md)
- [Scheduling and delivery](docs/scheduling.md)
- [Content and sourcing guidelines](docs/content.md)
- [Testing scenarios](docs/testing.md)
- [Security](docs/security.md)
- [Release notes](docs/release-notes.md)

## Licence

Code is MIT-licensed (see [LICENSE](LICENSE)). Lesson text is original writing. Each lesson lists
the sources it draws on.
