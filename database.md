# MockMate AI — Supabase Database Architecture & SQL Schema

This document contains the complete database design, table definitions, Row Level Security (RLS) policies, indexes, and Supabase Storage bucket configurations for **MockMate AI**.

---

## 1. Schema Overview

```
auth.users (Supabase Managed)
    │
    ▼ (1:1 cascade)
public.profiles
    │
    ▼ (1:N cascade)
public.interview_sessions
    ├──► public.session_answers (1:N cascade)
    └──► public.session_evaluations (1:1 cascade)

storage.buckets
    └──► 'resumes' (Private PDF Storage, scoped by user_id)
```

---

## 2. Table Definitions

### 1. `profiles`
Stores user profile information, extending `auth.users`.
- `id` (`uuid`, PK): References `auth.users(id)`.
- `name` (`text`, NOT NULL): Full user name.
- `email` (`text`, NOT NULL): User email address.
- `plan` (`text`, DEFAULT `'standard'`): Subscription plan (`'standard'` or `'premium'`).
- `created_at` (`timestamptz`, DEFAULT `now()`): Creation timestamp.
- `updated_at` (`timestamptz`, DEFAULT `now()`): Last update timestamp.

### 2. `interview_sessions`
Stores interview configuration, runtime telemetry, and session state.
- `id` (`text`, PK): Custom session ID matching frontend generation (e.g. `'sm3s7a9q2'`).
    - `user_id` (`uuid`, nullable FK): References `profiles(id)` on delete cascade; retained as nullable for compatibility, but current app sessions always use the authenticated user's ID.
- `role` (`text`, NOT NULL): Target job role (e.g. `'Frontend Developer'`).
- `level` (`text`): Target experience level (e.g. `'Senior (5-8 yrs)'`).
- `type` (`text`): Interview format (e.g. `'Technical'`, `'Behavioral'`, `'System Design'`).
- `persona` (`text`): Interviewer style (e.g. `'Supportive'`, `'Direct'`).
- `session_length` (`integer`, DEFAULT `30`): Target duration in minutes.
- `focus_areas` (`text[]`, DEFAULT `'{}'`): Array of focus topic chips.
- `job_description` (`text`): Custom job description text.
- `resume_url` (`text`): Storage path to the uploaded PDF resume.
- `voice` (`boolean`, DEFAULT `false`): True if voice recording mode was used.
- `duration_sec` (`integer`, DEFAULT `0`): Elapsed interview time in seconds.
- `total` (`integer`, DEFAULT `8`): Total questions planned for the session.
- `retry_of` (`text`, FK): Self-reference to parent session `id` for retry rounds.
- `notes` (`text`): Scratchpad notes taken in the interview sidebar.
- `created_at` (`timestamptz`, DEFAULT `now()`): Creation timestamp.

### 3. `session_answers`
Stores every question asked and answer recorded during an interview.
- `id` (`uuid`, PK, DEFAULT `gen_random_uuid()`): Unique answer ID.
- `session_id` (`text`, FK): References `interview_sessions(id)` on delete cascade.
- `question_index` (`integer`, NOT NULL, DEFAULT `1`): 1-based question order number.
- `q` (`text`, NOT NULL): The question prompt asked by the AI.
- `a` (`text`, NOT NULL, DEFAULT `''`): The user's response transcript, typed text, or code.
- `mode` (`text`, DEFAULT `'text'`): Input mode (`'text'`, `'voice'`, or `'code'`).
- `created_at` (`timestamptz`, DEFAULT `now()`): Timestamp.

### 4. `session_evaluations`
Stores evaluation rubrics, scores, and actionable feedback items.
- `id` (`uuid`, PK, DEFAULT `gen_random_uuid()`): Unique evaluation ID.
- `session_id` (`text`, FK, UNIQUE): References `interview_sessions(id)` on delete cascade.
- `overall` (`integer`, NOT NULL): Overall performance score (0 - 100).
- `communication` (`integer`, NOT NULL): Communication rubric score (0 - 100).
- `structure` (`integer`, NOT NULL): STAR structure score (0 - 100).
- `technical` (`integer`, NOT NULL): Technical depth score (0 - 100).
- `confidence` (`integer`): Confidence delivery score (0 - 100, nullable for non-voice sessions).
- `clarity` (`integer`): Clarity score (0 - 100, derived metric for dashboard).
- `actions` (`jsonb`, DEFAULT `'[]'`): Priority recommendations `[{ key, title, text, tag }]`.
- `summary` (`text`): Qualitative summary.
- `created_at` (`timestamptz`, DEFAULT `now()`): Evaluation timestamp.

---

## 3. Complete Copy-Paste SQL Script for Supabase

Paste this entire script into your **Supabase Dashboard → SQL Editor → New Query**, then click **Run**:

```sql
-- ============================================================================
-- MOCKMATE AI DATABASE SETUP SCRIPT (SUPABASE POSTGRESQL)
-- ============================================================================

-- 1. EXTENSIONS
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ============================================================================
-- 2. TABLES CREATION
-- ============================================================================

-- 2.1 PROFILES TABLE
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    name text not null,
    email text not null,
    plan text not null default 'standard' check (plan in ('standard', 'premium')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 2.2 INTERVIEW SESSIONS TABLE
create table if not exists public.interview_sessions (
    id text primary key,
    user_id uuid references public.profiles(id) on delete cascade,
    role text not null,
    level text,
    type text,
    persona text,
    session_length integer default 30,
    focus_areas text[] default '{}',
    job_description text,
    resume_url text,
    voice boolean not null default false,
    duration_sec integer not null default 0,
    total integer not null default 8,
    retry_of text references public.interview_sessions(id) on delete set null,
    notes text,
    created_at timestamptz not null default now()
);

-- Allow guest sessions on databases created before guest support was added.
alter table public.interview_sessions alter column user_id drop not null;

-- 2.3 SESSION ANSWERS TABLE
create table if not exists public.session_answers (
    id uuid primary key default gen_random_uuid(),
    session_id text not null references public.interview_sessions(id) on delete cascade,
    question_index integer not null default 1,
    q text not null,
    a text not null default '',
    mode text not null default 'text' check (mode in ('text', 'voice', 'code')),
    created_at timestamptz not null default now()
);

-- 2.4 SESSION EVALUATIONS TABLE
create table if not exists public.session_evaluations (
    id uuid primary key default gen_random_uuid(),
    session_id text not null unique references public.interview_sessions(id) on delete cascade,
    overall integer not null check (overall between 0 and 100),
    communication integer not null check (communication between 0 and 100),
    structure integer not null check (structure between 0 and 100),
    technical integer not null check (technical between 0 and 100),
    confidence integer check (confidence is null or (confidence between 0 and 100)),
    clarity integer check (clarity is null or (clarity between 0 and 100)),
    actions jsonb not null default '[]'::jsonb,
    summary text,
    created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. INDEXES FOR PERFORMANCE
-- ============================================================================

create index if not exists idx_interview_sessions_user_id 
    on public.interview_sessions(user_id, created_at desc);

create index if not exists idx_session_answers_session_id 
    on public.session_answers(session_id, question_index asc);

create index if not exists idx_session_evaluations_session_id 
    on public.session_evaluations(session_id);

-- ============================================================================
-- 4. AUTOMATIC PROFILE CREATION TRIGGER
-- ============================================================================

create or replace function public.handle_new_user()
returns trigger as $$
begin
    insert into public.profiles (id, name, email)
    values (
        new.id,
        coalesce(
            new.raw_user_meta_data->>'name',
            new.raw_user_meta_data->>'full_name',
            split_part(new.email, '@', 1)
        ),
        new.email
    )
    on conflict (id) do update set
        email = excluded.email,
        name = coalesce(excluded.name, profiles.name);
    return new;
end;
$$ language plpgsql security definer;

-- Trigger firing on every new signup in auth.users
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS across all tables
alter table public.profiles enable row level security;
alter table public.interview_sessions enable row level security;
alter table public.session_answers enable row level security;
alter table public.session_evaluations enable row level security;

-- 5.1 PROFILES POLICIES
drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
    on public.profiles for select
    to authenticated
    using (auth.uid() = id);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
    on public.profiles for insert
    to authenticated
    with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
    on public.profiles for update
    to authenticated
    using (auth.uid() = id)
    with check (auth.uid() = id);

-- 5.2 INTERVIEW SESSIONS POLICIES (Authenticated users only)
revoke all on table public.interview_sessions from public, anon;
grant select, insert, update on table public.interview_sessions to authenticated;

drop policy if exists "Users can view their own sessions" on public.interview_sessions;
drop policy if exists "Anyone can view interview sessions" on public.interview_sessions;
create policy "Users can view their own sessions"
    on public.interview_sessions for select
    to authenticated
    using (auth.uid() = user_id);

drop policy if exists "Users can insert their own sessions" on public.interview_sessions;
drop policy if exists "Anyone can insert interview sessions" on public.interview_sessions;
create policy "Users can insert their own sessions"
    on public.interview_sessions for insert
    to authenticated
    with check (auth.uid() = user_id);

drop policy if exists "Users can update their own sessions" on public.interview_sessions;
drop policy if exists "Anyone can update interview sessions" on public.interview_sessions;
create policy "Users can update their own sessions"
    on public.interview_sessions for update
    to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own sessions" on public.interview_sessions;
create policy "Users can delete their own sessions"
    on public.interview_sessions for delete
    to authenticated
    using (auth.uid() = user_id);

-- Restrictive owner check overrides any broader permissive policy above.
drop policy if exists "Restrict interview sessions to owner" on public.interview_sessions;
create policy "Restrict interview sessions to owner"
    on public.interview_sessions as restrictive
    for all
    to anon, authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id);

-- 5.3 SESSION ANSWERS POLICIES
revoke all on table public.session_answers from public, anon;
grant select, insert on table public.session_answers to authenticated;

drop policy if exists "Users can view their session answers" on public.session_answers;
create policy "Users can view their session answers"
    on public.session_answers for select
    to authenticated
    using (
        exists (
            select 1 from public.interview_sessions
            where interview_sessions.id = session_answers.session_id
              and interview_sessions.user_id = auth.uid()
        )
    );

drop policy if exists "Users can insert their session answers" on public.session_answers;
create policy "Users can insert their session answers"
    on public.session_answers for insert
    to authenticated
    with check (
        exists (
            select 1 from public.interview_sessions
            where interview_sessions.id = session_answers.session_id
              and interview_sessions.user_id = auth.uid()
        )
    );

drop policy if exists "Users can delete their session answers" on public.session_answers;
create policy "Users can delete their session answers"
    on public.session_answers for delete
    to authenticated
    using (
        exists (
            select 1 from public.interview_sessions
            where interview_sessions.id = session_answers.session_id
              and interview_sessions.user_id = auth.uid()
        )
    );

-- 5.4 SESSION EVALUATIONS POLICIES
drop policy if exists "Users can view their session evaluations" on public.session_evaluations;
create policy "Users can view their session evaluations"
    on public.session_evaluations for select
    to authenticated
    using (
        exists (
            select 1 from public.interview_sessions
            where interview_sessions.id = session_evaluations.session_id
              and interview_sessions.user_id = auth.uid()
        )
    );

drop policy if exists "Users can insert their session evaluations" on public.session_evaluations;
create policy "Users can insert their session evaluations"
    on public.session_evaluations for insert
    to authenticated
    with check (
        exists (
            select 1 from public.interview_sessions
            where interview_sessions.id = session_evaluations.session_id
              and interview_sessions.user_id = auth.uid()
        )
    );

drop policy if exists "Users can update their session evaluations" on public.session_evaluations;
create policy "Users can update their session evaluations"
    on public.session_evaluations for update
    to authenticated
    using (
        exists (
            select 1 from public.interview_sessions
            where interview_sessions.id = session_evaluations.session_id
              and interview_sessions.user_id = auth.uid()
        )
    );

-- ============================================================================
-- 6. STORAGE BUCKET CONFIGURATION (RESUMES)
-- ============================================================================

-- Create private bucket for resumes if not exists
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
    'resumes',
    'resumes',
    false,
    5242880, -- 5 MB in bytes
    array['application/pdf']
)
on conflict (id) do update set
    public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['application/pdf'];

-- Storage RLS: Users can upload to folder: {user_id}/{filename}
drop policy if exists "Users can upload their own resume" on storage.objects;
create policy "Users can upload their own resume"
    on storage.objects for insert
    to authenticated
    with check (
        bucket_id = 'resumes' and
        (storage.foldername(name))[1] = auth.uid()::text
    );

-- Storage RLS: Users can read their own resume
drop policy if exists "Users can read their own resume" on storage.objects;
create policy "Users can read their own resume"
    on storage.objects for select
    to authenticated
    using (
        bucket_id = 'resumes' and
        (storage.foldername(name))[1] = auth.uid()::text
    );

-- Storage RLS: Users can delete their own resume
drop policy if exists "Users can delete their own resume" on storage.objects;
create policy "Users can delete their own resume"
    on storage.objects for delete
    to authenticated
    using (
        bucket_id = 'resumes' and
        (storage.foldername(name))[1] = auth.uid()::text
    );
```
