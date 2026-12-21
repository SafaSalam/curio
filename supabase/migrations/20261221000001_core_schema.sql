-- Curio core schema
-- Conventions: UTC timestamptz everywhere; local wall-clock values are
-- stored as `date` / `time` alongside an IANA timezone.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────────────────────
-- Helpers
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.is_valid_timezone(tz text)
returns boolean
language sql
stable
as $$
  select exists (select 1 from pg_timezone_names where name = tz);
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Profiles
-- ─────────────────────────────────────────────────────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  timezone text not null default 'UTC' check (public.is_valid_timezone(timezone)),
  morning_delivery_time time not null default '09:00',
  evening_delivery_time time not null default '19:00',
  desktop_notifications boolean not null default true,
  popup_delivery boolean not null default true,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_morning_before_evening check (morning_delivery_time < evening_delivery_time)
);

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Create a profile row automatically for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  tz text := coalesce(new.raw_user_meta_data ->> 'timezone', 'UTC');
begin
  if not public.is_valid_timezone(tz) then
    tz := 'UTC';
  end if;
  insert into public.profiles (id, display_name, timezone)
  values (new.id, nullif(left(new.raw_user_meta_data ->> 'display_name', 80), ''), tz)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────────────────────────────────────────────────────────
-- Editorial content
-- ─────────────────────────────────────────────────────────────────────────────

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  parent_topic_id uuid references public.topics (id) on delete set null,
  description text not null default '',
  visual_theme text,
  constraint topics_not_own_parent check (parent_topic_id is null or parent_topic_id <> id)
);
create index topics_parent_idx on public.topics (parent_topic_id);

-- Explicit, curated relationships between topics (used by the constellation).
create table public.topic_relations (
  from_topic_id uuid not null references public.topics (id) on delete cascade,
  to_topic_id uuid not null references public.topics (id) on delete cascade,
  label text,
  primary key (from_topic_id, to_topic_id),
  constraint topic_relations_no_self check (from_topic_id <> to_topic_id)
);
create index topic_relations_to_idx on public.topic_relations (to_topic_id);

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 1 and 200),
  subtitle text not null default '',
  teaser text not null default '',
  body jsonb not null check (jsonb_typeof(body) = 'object' and jsonb_typeof(body -> 'blocks') = 'array'),
  hero_image_url text not null,
  hero_image_alt text not null default '',
  hero_image_credit text,
  topic_id uuid not null references public.topics (id),
  subtopic text not null default '',
  estimated_read_minutes smallint not null check (estimated_read_minutes between 1 and 30),
  word_count integer not null check (word_count > 0),
  editorial_status text not null default 'draft'
    check (editorial_status in ('draft', 'in_review', 'approved', 'retired')),
  author text not null default 'Curio Editors',
  reflection_question text,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint articles_published_when_approved
    check (editorial_status <> 'approved' or published_at is not null)
);
create index articles_topic_idx on public.articles (topic_id);
create index articles_status_idx on public.articles (editorial_status) where editorial_status = 'approved';
create trigger articles_touch before update on public.articles
  for each row execute function public.touch_updated_at();

-- Concept topics an article covers (domain → … → concept path).
create table public.article_concepts (
  article_id uuid not null references public.articles (id) on delete cascade,
  topic_id uuid not null references public.topics (id) on delete cascade,
  position smallint not null default 0,
  primary key (article_id, topic_id)
);
create index article_concepts_topic_idx on public.article_concepts (topic_id);

create table public.article_sources (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 400),
  url text check (url is null or url ~ '^https?://'),
  publisher text,
  source_type text not null default 'website'
    check (source_type in ('book', 'article', 'journal', 'encyclopedia', 'website', 'primary', 'report')),
  publication_date text,
  position smallint not null default 0
);
create index article_sources_article_idx on public.article_sources (article_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Per-user data
-- ─────────────────────────────────────────────────────────────────────────────

create table public.daily_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  article_id uuid not null references public.articles (id),
  local_date date not null,
  slot text not null check (slot in ('morning', 'evening')),
  scheduled_for timestamptz not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'delivered', 'opened', 'completed', 'missed')),
  is_rerun boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- exactly one lesson per slot per day
  constraint daily_readings_one_per_slot unique (user_id, local_date, slot),
  -- never the same article twice on one day
  constraint daily_readings_distinct_per_day unique (user_id, local_date, article_id)
);
-- never assign an article twice unless the library was exhausted (rerun)
create unique index daily_readings_no_repeat on public.daily_readings (user_id, article_id) where not is_rerun;
create index daily_readings_user_date_idx on public.daily_readings (user_id, local_date desc);
create index daily_readings_due_idx on public.daily_readings (scheduled_for) where status = 'scheduled';
create trigger daily_readings_touch before update on public.daily_readings
  for each row execute function public.touch_updated_at();

create table public.reading_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  article_id uuid not null references public.articles (id) on delete cascade,
  progress_percentage numeric(5, 2) not null default 0 check (progress_percentage between 0 and 100),
  completed_at timestamptz,
  reading_duration_seconds integer not null default 0 check (reading_duration_seconds >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, article_id)
);
create index reading_progress_completed_idx on public.reading_progress (user_id, completed_at desc)
  where completed_at is not null;

-- Merge concurrent/offline updates without losing information:
-- progress and duration only grow; the first completion time wins.
create or replace function public.merge_reading_progress()
returns trigger
language plpgsql
as $$
begin
  new.progress_percentage := greatest(old.progress_percentage, new.progress_percentage);
  new.reading_duration_seconds := greatest(old.reading_duration_seconds, new.reading_duration_seconds);
  new.completed_at := case
    when old.completed_at is null then new.completed_at
    when new.completed_at is null then old.completed_at
    else least(old.completed_at, new.completed_at)
  end;
  if new.completed_at is not null then
    new.progress_percentage := 100;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger reading_progress_merge before update on public.reading_progress
  for each row execute function public.merge_reading_progress();

create or replace function public.reading_progress_normalize_insert()
returns trigger
language plpgsql
as $$
begin
  if new.completed_at is not null then
    new.progress_percentage := 100;
  end if;
  return new;
end;
$$;
create trigger reading_progress_insert before insert on public.reading_progress
  for each row execute function public.reading_progress_normalize_insert();

-- When an article is completed, mark today's matching assignment complete.
create or replace function public.complete_matching_reading()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.completed_at is not null then
    update public.daily_readings
       set status = 'completed'
     where user_id = new.user_id and article_id = new.article_id and status <> 'completed';
  end if;
  return new;
end;
$$;
create trigger reading_progress_completes_reading after insert or update on public.reading_progress
  for each row execute function public.complete_matching_reading();

create table public.saved_articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  article_id uuid not null references public.articles (id) on delete cascade,
  saved_at timestamptz not null default now(),
  unique (user_id, article_id)
);
create index saved_articles_user_idx on public.saved_articles (user_id, saved_at desc);

create table public.reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  article_id uuid not null references public.articles (id) on delete cascade,
  response text not null check (char_length(response) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index reflections_user_idx on public.reflections (user_id, created_at desc);

create table public.devices (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null check (platform in ('web', 'desktop', 'ios', 'android')),
  push_token text,
  label text check (label is null or char_length(label) <= 120),
  last_seen_at timestamptz not null default now()
);
create index devices_user_idx on public.devices (user_id);

-- Delivery log: one row per (user, delivery, device) so failures are visible.
create table public.delivery_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id uuid references public.devices (id) on delete set null,
  delivery_key text not null check (delivery_key ~ '^\d{4}-\d{2}-\d{2}:(morning|evening)$'),
  outcome text not null check (outcome in ('popup', 'notification', 'missed', 'failed', 'opened')),
  detail text check (detail is null or char_length(detail) <= 1000),
  created_at timestamptz not null default now()
);
create index delivery_events_user_idx on public.delivery_events (user_id, created_at desc);
