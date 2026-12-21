# Release notes

## 0.1.0 — first preview

- **Library:** 54 sourced lessons across 13 domains, with generated hero art and a curated
  concept constellation.
- **Engine:** two lessons a day from different domains, deterministic and never repeated. Curio
  resurfaces older lessons only once the library runs out. Scheduling handles timezones and DST,
  and missed lessons go to the archive instead of piling up.
- **Web:** home, reader (progress, resume, save, share, reflection), library, constellation and
  settings. Supports guest mode, email/password and Google sign-in, password reset and account
  deletion.
- **Desktop:** tray app that keeps running in the background and opens a popup when a lesson is due,
  with native notifications as a fallback. Optional launch at login, single instance, offline SQLite
  and recovery after sleep.
- **Mobile:** local notifications with deep links, offline SQLite, reader, library, settings, and
  email/password sync.
- **Backend:** Supabase schema with row-level security, an assignment RPC, a progress-merge trigger
  and a `delete-account` Edge Function.

### Known limitations

- Not yet run against a hosted Supabase project.
- The mobile app has not been tested on a physical device or emulator.
- Desktop has only been tested on Linux.
- Google sign-in is only available on the web.
