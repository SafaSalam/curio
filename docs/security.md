# Security

- **No secrets in the repository.** `.env.example` holds placeholders only. Real values belong in
  untracked `.env*` files or in your host's secret store.
- **Client apps only ever receive the anon key.** `SUPABASE_SERVICE_ROLE_KEY` exists only inside the
  `delete-account` Edge Function, where Supabase injects it.
- **Row-level security** is enabled on every table:
  - Users can read and write only their own profile, progress, saved articles, reflections, devices
    and delivery events.
  - Articles and topics are public to read, approved articles only.
  - Daily readings are created only through the security-definer RPC, which pins `search_path`.
- **Account deletion** requires a valid session token and the confirmation phrase
  `DELETE MY ACCOUNT`. CORS is limited to `CURIO_ALLOWED_ORIGINS`. Every user table has
  `on delete cascade` to `auth.users`, and the database suite tests this.
- **Content safety:**
  - Markdown is parsed into a typed AST and never rendered with `dangerouslySetInnerHTML`.
  - Links are restricted to http, https and mailto.
  - Mobile deep links accept only `curio://read/<known slug>`.
- **Desktop hardening:**
  - Strict CSP.
  - The popup window has no SQL capability.
  - Popup actions are validated and checked against known articles.
  - Routes and delivery keys are validated in Rust before a window is opened.
- **No tracking.** There are no analytics, ads or third-party scripts. Fonts are bundled.

Found a vulnerability? Please open a private security advisory on GitHub rather than a public issue.
