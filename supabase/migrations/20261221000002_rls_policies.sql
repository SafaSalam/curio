-- Row Level Security
-- * Approved editorial content is world-readable (anon + authenticated).
-- * Everything user-specific is visible and writable only by its owner.
-- * Content is written only by the service role (seeding pipeline), which bypasses RLS.

alter table public.profiles enable row level security;
alter table public.topics enable row level security;
alter table public.topic_relations enable row level security;
alter table public.articles enable row level security;
alter table public.article_concepts enable row level security;
alter table public.article_sources enable row level security;
alter table public.daily_readings enable row level security;
alter table public.reading_progress enable row level security;
alter table public.saved_articles enable row level security;
alter table public.reflections enable row level security;
alter table public.devices enable row level security;
alter table public.delivery_events enable row level security;

-- ── Public content ──────────────────────────────────────────────────────────

create policy "topics are public" on public.topics for select to anon, authenticated using (true);
create policy "topic relations are public" on public.topic_relations for select to anon, authenticated using (true);

create policy "approved articles are public" on public.articles
  for select to anon, authenticated using (editorial_status = 'approved');

create policy "concepts of approved articles are public" on public.article_concepts
  for select to anon, authenticated
  using (exists (select 1 from public.articles a where a.id = article_id and a.editorial_status = 'approved'));

create policy "sources of approved articles are public" on public.article_sources
  for select to anon, authenticated
  using (exists (select 1 from public.articles a where a.id = article_id and a.editorial_status = 'approved'));

-- ── Owner-only data ─────────────────────────────────────────────────────────

create policy "read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "insert own profile" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));

-- Daily readings are created by the assignment RPC (security definer);
-- clients may only read them and update their status.
create policy "read own readings" on public.daily_readings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "update own reading status" on public.daily_readings
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own progress" on public.reading_progress
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own saved articles" on public.saved_articles
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own reflections" on public.reflections
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own devices" on public.devices
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "read own delivery events" on public.delivery_events
  for select to authenticated using (user_id = (select auth.uid()));
create policy "log own delivery events" on public.delivery_events
  for insert to authenticated with check (user_id = (select auth.uid()));

-- Clients may change only these daily_readings columns.
revoke update on public.daily_readings from authenticated;
grant update (status) on public.daily_readings to authenticated;

-- Base privileges (Supabase grants these by default; explicit for portability).
grant usage on schema public to anon, authenticated;
grant select on public.topics, public.topic_relations, public.articles, public.article_concepts,
  public.article_sources to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.daily_readings to authenticated;
grant select, insert, update, delete on public.reading_progress, public.saved_articles,
  public.reflections, public.devices to authenticated;
grant select, insert on public.delivery_events to authenticated;
