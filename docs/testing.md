# Testing scenarios

Status key: ✅ verified (automated test or observed in the running app) · 🧪 covered by unit tests
only · ⏳ not yet verified.

## Shared logic

| Scenario                                                                   | Status | Where                                                   |
| -------------------------------------------------------------------------- | ------ | ------------------------------------------------------- |
| Exactly two lessons a day, from different domains, approved only           | ✅     | `packages/scheduling/test/assignment.test.ts`, DB suite |
| Never repeats; resurfaces the oldest lessons once the library is exhausted | ✅     | assignment tests, DB suite                              |
| Assignment is idempotent (same user and date give the same lessons)        | ✅     | assignment tests, DB suite (unique constraint)          |
| Spring-forward gap and fall-back overlap, across several zones             | ✅     | `timezone.test.ts`, DB `slot_instant` test              |
| Missed lessons: catch up within 6 hours, archive the rest, no backlog      | ✅     | `delivery.test.ts`                                      |
| Progress never goes backwards; completion is permanent                     | ✅     | `store.test.ts`, DB merge trigger test                  |
| Offline outbox is pushed before pulling                                    | ✅     | `store.test.ts` with a fake remote                      |
| Markdown sanitising (scripts, `javascript:` links, raw HTML)               | ✅     | `markdown.test.ts`                                      |
| Design-token colours meet WCAG AA contrast                                 | ✅     | `contrast.test.ts`                                      |

## Database (Postgres 16, `scripts/test-db.sh`)

| Scenario                                                                        | Status |
| ------------------------------------------------------------------------------- | ------ |
| RLS: users cannot read or write other users' rows                               | ✅     |
| Drafts are hidden from anon and authenticated users                             | ✅     |
| `assign_daily_readings` RPC: rules above, and changing the schedule reschedules | ✅     |
| Deleting an account cascades to every user table                                | ✅     |
| Migrations applied to a hosted Supabase project                                 | ⏳     |

## Web

| Scenario                                                                                                                      | Status                                 |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Production build (static lesson pages)                                                                                        | ✅                                     |
| Home, reader, library, constellation, settings and welcome in desktop and mobile viewports, light and dark, no console errors | ✅ (Playwright)                        |
| Guest mode end to end                                                                                                         | ✅                                     |
| Email sign-up and sign-in, password reset, Google OAuth, cross-device sync                                                    | ⏳ needs a Supabase project            |
| Account deletion via the Edge Function                                                                                        | 🧪 function tests (Deno); not deployed |

## Desktop (Linux, real Tauri binary under Xvfb)

| Scenario                                                               | Status                                           |
| ---------------------------------------------------------------------- | ------------------------------------------------ |
| Closing the window hides it and the process keeps running              | ✅                                               |
| A second launch focuses the existing instance                          | ✅                                               |
| Popup appears at the scheduled time while the main window is hidden    | ✅                                               |
| Popup actions (complete) are saved to SQLite through the bridge        | ✅                                               |
| Restarting does not show a duplicate popup                             | ✅                                               |
| Launch at login writes or removes the autostart entry, with `--hidden` | ✅                                               |
| Quit from Settings ends the process                                    | ✅                                               |
| Native notification fallback                                           | 🧪                                               |
| Wake from sleep triggers catch-up                                      | 🧪 (`detect_wake` and catch-up logic)            |
| Tray menu clicks                                                       | ⏳ (no system tray host in the test environment) |
| macOS and Windows builds                                               | ⏳                                               |

## Mobile

| Scenario                                                                                   | Status          |
| ------------------------------------------------------------------------------------------ | --------------- |
| Notification plan: content, deep links, idempotent keys, nothing for completed lessons     | ✅ unit tests   |
| UI (Today, reader with progress and resume, library, settings, welcome) via the web export | ✅ (Playwright) |
| Android Hermes bundle export                                                               | ✅              |
| Scheduled notifications, permission prompts, tap → reader on a device                      | ⏳              |
| SQLite storage and Hermes `Intl` time zones on a device                                    | ⏳              |
| iOS build                                                                                  | ⏳              |
