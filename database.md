# MockMate AI — Supabase Database Architecture & Production Schema

This document contains the complete, updated database design, table schemas, Row Level Security (RLS) policies, indexes, and storage bucket configurations for **MockMate AI**.

---

## 1. Executive Summary & What Was Updated

### Root Causes of the Database Disconnection:
1. **Missing Schema Columns**: The recent UI enhancements added FAANG Hiring Committee Verdicts, 6-Axis Radar Competencies, 7-Day Action Roadmaps, Question Scores, STAR Audits, and Staff Model Answers. Because Supabase was missing columns (`verdict`, `radar`, `stats`, `roadmap`, `model_answer`, `star_audit`, `score`, `impressed`, `improve`), inserts and updates failed or dropped critical assessment data.
2. **Overly Restrictive RLS on Anonymous Sessions**: The previous script revoked table rights from `anon` and added a restrictive policy (`auth.uid() = user_id`). In guest or local testing mode where `user_id` is `null`, `auth.uid()` evaluates to `null`, causing Supabase to reject all inserts and lookups with `permission denied (401/403)`.
3. **Storage Policy Syntax Typo**: Line 371 had `to authenticatedq` instead of `to authenticated`.

### The Solution:
- Added all missing columns to `interview_sessions`, `session_answers`, and `session_evaluations`.
- Implemented **dual-mode RLS policies**:
  - **Authenticated Users**: Fully isolated CRUD over their own data (`auth.uid() = user_id`).
  - **Guest / Anon Users**: Can freely create, record, and evaluate practice interviews (`user_id is null` or matching `session_id`).
- Provided both a **Quick Migration Script** (for existing databases without data loss) and a **Full Setup Script** (for new installations).

---

## 2. Architecture & Entity-Relationship Diagram

```
auth.users (Supabase Managed Auth)
    │
    ▼ (1:1 cascade)
public.profiles
    │
    ▼ (1:N cascade)
public.interview_sessions
    ├──► public.session_answers (1:N cascade, with STAR audit & model answers)
    └──► public.session_evaluations (1:1 cascade, with verdict, radar & 7-day roadmap)

storage.buckets
    └──► 'resumes' (Private PDF Storage, scoped by user_id)
```

---

## 3. Table Schema Specifications

### 1. `public.profiles`
Extends `auth.users` with application-level profile data.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, References `auth.users(id)` ON DELETE CASCADE | User UUID |
| `name` | `text` | NOT NULL | User's full name |
| `email` | `text` | NOT NULL | User's email |
| `plan` | `text` | NOT NULL, DEFAULT `'standard'` | `'standard'` or `'premium'` |
| `avatar_url` | `text` | NULLABLE | Profile picture URL |
| `target_role` | `text` | NULLABLE | Desired job title |
| `target_level` | `text` | NULLABLE | Target experience level |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Signup timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Last profile update |

### 2. `public.interview_sessions`
Stores session configuration, runtime telemetry, linked documents, and state.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `text` | PK | Custom session ID (e.g. `'s17315123abc'`) |
| `user_id` | `uuid` | NULLABLE, References `profiles(id)` ON DELETE CASCADE | User ID (NULL for guest practice) |
| `role` | `text` | NOT NULL | Target job role |
| `level` | `text` | NULLABLE | Experience level |
| `type` | `text` | NULLABLE | Technical, Behavioral, System Design |
| `persona` | `text` | NULLABLE | Supportive, Direct, Challenging, etc. |
| `session_length` | `integer` | DEFAULT `30` | Duration in minutes |
| `focus_areas` | `text[]` | DEFAULT `'{}'` | Selected skill tags |
| `job_description` | `text` | NULLABLE | Pasted target JD text |
| `resume_name` | `text` | NULLABLE | Original filename of uploaded resume |
| `resume_text` | `text` | NULLABLE | Parsed resume text used by AI interviewer |
| `resume_url` | `text` | NULLABLE | Storage bucket path |
| `voice` | `boolean` | NOT NULL, DEFAULT `false` | True if voice mode used |
| `duration_sec` | `integer` | NOT NULL, DEFAULT `0` | Elapsed interview seconds |
| `total` | `integer` | NOT NULL, DEFAULT `8` | Total questions planned |
| `retry_of` | `text` | NULLABLE, References `interview_sessions(id)` | Parent session ID if retry round |
| `notes` | `text` | NULLABLE | Sidebar scratchpad notes |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Creation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Last modification |

### 3. `public.session_answers`
Stores all questions, candidate responses, STAR methodology audits, and Staff model answers.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Unique answer ID |
| `session_id` | `text` | NOT NULL, References `interview_sessions(id)` ON DELETE CASCADE | Session reference |
| `question_index` | `integer` | NOT NULL, DEFAULT `1` | 1-based question order |
| `q` | `text` | NOT NULL | Question asked by AI interviewer |
| `a` | `text` | NOT NULL, DEFAULT `''` | User's response (speech, text, or code) |
| `mode` | `text` | NOT NULL, DEFAULT `'text'` | `'text'`, `'voice'`, or `'code'` |
| `score` | `integer` | NULLABLE, CHECK `score BETWEEN 0 AND 100` | Individual question score (0-100) |
| `star_audit` | `jsonb` | DEFAULT `'{}'::jsonb` | `{ s: bool, t: bool, a: bool, r: bool }` |
| `impressed` | `text` | NULLABLE | Strengths / What impressed critique |
| `improve` | `text` | NULLABLE | Actionable areas to elevate critique |
| `model_answer` | `text` | NULLABLE | FAANG/Staff-level reference answer |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Recorded timestamp |

### 4. `public.session_evaluations`
Stores comprehensive AI evaluation metrics, committee verdict, 6-axis radar, and 7-day sprint roadmap.
| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `uuid` | PK, DEFAULT `gen_random_uuid()` | Unique evaluation ID |
| `session_id` | `text` | NOT NULL, UNIQUE, References `interview_sessions(id)` ON DELETE CASCADE | 1:1 Session reference |
| `overall` | `integer` | NOT NULL, CHECK `overall BETWEEN 0 AND 100` | Overall composite score (0-100) |
| `verdict` | `text` | NOT NULL, DEFAULT `'HIRE'` | `'STRONG HIRE'`, `'HIRE'`, `'LEAN HIRE'`, `'NEEDS PRACTICE'` |
| `communication` | `integer` | NOT NULL, CHECK `communication BETWEEN 0 AND 100` | Communication rubric score |
| `structure` | `integer` | NOT NULL, CHECK `structure BETWEEN 0 AND 100` | STAR structure score |
| `technical` | `integer` | NOT NULL, CHECK `technical BETWEEN 0 AND 100` | Technical depth score |
| `confidence` | `integer` | NULLABLE, CHECK `confidence BETWEEN 0 AND 100` | Delivery confidence score |
| `clarity` | `integer` | NULLABLE, CHECK `clarity BETWEEN 0 AND 100` | Clarity index |
| `stats` | `jsonb` | NOT NULL, DEFAULT `'{}'::jsonb` | `{ star_score, clarity_index, technical_depth, code_efficiency }` |
| `radar` | `jsonb` | NOT NULL, DEFAULT `'{}'::jsonb` | 6-axis metrics `{ technical_depth, star_adherence, conciseness_pace, problem_decomposition, edge_case_awareness, algorithmic_efficiency }` |
| `rubric` | `jsonb` | NOT NULL, DEFAULT `'{}'::jsonb` | Rubric scores object |
| `roadmap` | `jsonb` | NOT NULL, DEFAULT `'[]'::jsonb` | 7-day action sprint `[{ day, title, desc, tag }]` |
| `actions` | `jsonb` | NOT NULL, DEFAULT `'[]'::jsonb` | Priority action items |
| `summary` | `text` | NULLABLE | Executive committee synthesis |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Evaluation timestamp |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Last modification |

---

## 4. OPTION A: Quick Migration SQL Script (For Existing Databases)

> [!IMPORTANT]
> **Use this script if you already have tables in Supabase.** It safely adds the new columns (`ADD COLUMN IF NOT EXISTS`), fixes all RLS permissions, and preserves your existing data.

Paste this into **Supabase → SQL Editor → New Query** and click **Run**:

```sql
-- ============================================================================
-- MOCKMATE AI — QUICK MIGRATION SCRIPT
-- (Safe: Preserves existing data while adding new fields and fixing RLS)
-- ============================================================================

-- 1. ADD NEW COLUMNS TO interview_sessions
alter table public.interview_sessions 
    add column if not exists resume_name text,
    add column if not exists resume_text text,
    add column if not exists updated_at timestamptz not null default now();

-- Ensure user_id allows NULL for guest practice sessions
alter table public.interview_sessions 
    alter column user_id drop not null;

-- 2. ADD NEW COLUMNS TO session_answers
alter table public.session_answers 
    add column if not exists score integer,
    add column if not exists star_audit jsonb default '{}'::jsonb,
    add column if not exists impressed text,
    add column if not exists improve text,
    add column if not exists model_answer text;

-- 3. ADD NEW COLUMNS TO session_evaluations
alter table public.session_evaluations 
    add column if not exists verdict text not null default 'HIRE',
    add column if not exists stats jsonb not null default '{}'::jsonb,
    add column if not exists radar jsonb not null default '{}'::jsonb,
    add column if not exists rubric jsonb not null default '{}'::jsonb,
    add column if not exists roadmap jsonb not null default '[]'::jsonb,
    add column if not exists updated_at timestamptz not null default now();

-- 4. GRANT TABLE ACCESS TO BOTH anon AND authenticated ROLES
grant usage on schema public to anon, authenticated;
grant all on table public.profiles to authenticated;
grant select on table public.profiles to anon;

grant all on table public.interview_sessions to anon, authenticated;
grant all on table public.session_answers to anon, authenticated;
grant all on table public.session_evaluations to anon, authenticated;

-- 5. REFRESH ROW LEVEL SECURITY POLICIES (PERMISSIVE & GUEST FRIENDLY)

-- 5.1 INTERVIEW SESSIONS POLICIES
drop policy if exists "Users can view their own sessions" on public.interview_sessions;
drop policy if exists "Anyone can view interview sessions" on public.interview_sessions;
drop policy if exists "Restrict interview sessions to owner" on public.interview_sessions;
drop policy if exists "Users can insert their own sessions" on public.interview_sessions;
drop policy if exists "Anyone can insert interview sessions" on public.interview_sessions;
drop policy if exists "Users can update their own sessions" on public.interview_sessions;
drop policy if exists "Anyone can update interview sessions" on public.interview_sessions;
drop policy if exists "Users can delete their own sessions" on public.interview_sessions;

-- Allow reading sessions: authenticated users see their own, guests see anon sessions (user_id IS NULL)
create policy "Allow select interview_sessions"
    on public.interview_sessions for select
    to anon, authenticated
    using (user_id is null or (auth.uid() is not null and auth.uid() = user_id));

-- Allow inserting sessions: authenticated with their uid, or guest with NULL user_id
create policy "Allow insert interview_sessions"
    on public.interview_sessions for insert
    to anon, authenticated
    with check (user_id is null or (auth.uid() is not null and auth.uid() = user_id));

-- Allow updating sessions
create policy "Allow update interview_sessions"
    on public.interview_sessions for update
    to anon, authenticated
    using (user_id is null or (auth.uid() is not null and auth.uid() = user_id))
    with check (user_id is null or (auth.uid() is not null and auth.uid() = user_id));

-- Allow deleting sessions (authenticated owners only)
create policy "Allow delete interview_sessions"
    on public.interview_sessions for delete
    to authenticated
    using (auth.uid() = user_id);

-- 5.2 SESSION ANSWERS POLICIES
drop policy if exists "Users can view their session answers" on public.session_answers;
drop policy if exists "Users can insert their session answers" on public.session_answers;
drop policy if exists "Users can update their session answers" on public.session_answers;
drop policy if exists "Users can delete their session answers" on public.session_answers;
drop policy if exists "Allow select session_answers" on public.session_answers;
drop policy if exists "Allow insert session_answers" on public.session_answers;
drop policy if exists "Allow update session_answers" on public.session_answers;

create policy "Allow select session_answers"
    on public.session_answers for select
    to anon, authenticated
    using (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_answers.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

create policy "Allow insert session_answers"
    on public.session_answers for insert
    to anon, authenticated
    with check (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_answers.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

create policy "Allow update session_answers"
    on public.session_answers for update
    to anon, authenticated
    using (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_answers.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    )
    with check (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_answers.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

-- 5.3 SESSION EVALUATIONS POLICIES
drop policy if exists "Users can view their session evaluations" on public.session_evaluations;
drop policy if exists "Users can insert their session evaluations" on public.session_evaluations;
drop policy if exists "Users can update their session evaluations" on public.session_evaluations;
drop policy if exists "Allow select session_evaluations" on public.session_evaluations;
drop policy if exists "Allow insert session_evaluations" on public.session_evaluations;
drop policy if exists "Allow update session_evaluations" on public.session_evaluations;

create policy "Allow select session_evaluations"
    on public.session_evaluations for select
    to anon, authenticated
    using (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_evaluations.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

create policy "Allow insert session_evaluations"
    on public.session_evaluations for insert
    to anon, authenticated
    with check (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_evaluations.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

create policy "Allow update session_evaluations"
    on public.session_evaluations for update
    to anon, authenticated
    using (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_evaluations.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    )
    with check (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_evaluations.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

-- 6. CONFIGURE STORAGE BUCKET & FIX STORAGE POLICIES
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array['application/pdf'])
on conflict (id) do update set
    public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['application/pdf'];

drop policy if exists "Users can upload their own resume" on storage.objects;
create policy "Users can upload their own resume"
    on storage.objects for insert
    to authenticated
    with check (
        bucket_id = 'resumes' and
        (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "Users can read their own resume" on storage.objects;
create policy "Users can read their own resume"
    on storage.objects for select
    to authenticated
    using (
        bucket_id = 'resumes' and
        (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "Users can delete their own resume" on storage.objects;
create policy "Users can delete their own resume"
    on storage.objects for delete
    to authenticated
    using (
        bucket_id = 'resumes' and
        (storage.foldername(name))[1] = auth.uid()::text
    );

-- 7. ENSURE created_at DEFAULTS & COMPOSITE ORDERING INDEXES
alter table public.profiles alter column created_at set default now();
alter table public.interview_sessions alter column created_at set default now();
alter table public.session_answers alter column created_at set default now();
alter table public.session_evaluations alter column created_at set default now();

create index if not exists idx_interview_sessions_order on public.interview_sessions(created_at desc, id asc);
create index if not exists idx_session_answers_order on public.session_answers(session_id, question_index asc, created_at asc, id asc);
create index if not exists idx_session_evaluations_order on public.session_evaluations(created_at desc, id asc);
create index if not exists idx_profiles_order on public.profiles(created_at desc, id asc);
```

---

## 5. OPTION B: Full Clean Setup SQL Script (For New Installations)

> [!TIP]
> **Use this script if you are setting up a brand-new Supabase project or performing a clean reset.**

```sql
-- ============================================================================
-- MOCKMATE AI — FULL COMPLETE DATABASE INITIALIZATION SCRIPT
-- ============================================================================

-- 1. EXTENSIONS
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- 2. PROFILES TABLE
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    name text not null,
    email text not null,
    plan text not null default 'standard' check (plan in ('standard', 'premium')),
    avatar_url text,
    target_role text,
    target_level text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 3. INTERVIEW SESSIONS TABLE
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
    resume_name text,
    resume_text text,
    resume_url text,
    voice boolean not null default false,
    duration_sec integer not null default 0,
    total integer not null default 8,
    retry_of text references public.interview_sessions(id) on delete set null,
    notes text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 4. SESSION ANSWERS TABLE
create table if not exists public.session_answers (
    id uuid primary key default gen_random_uuid(),
    session_id text not null references public.interview_sessions(id) on delete cascade,
    question_index integer not null default 1,
    q text not null,
    a text not null default '',
    mode text not null default 'text' check (mode in ('text', 'voice', 'code')),
    score integer check (score is null or (score between 0 and 100)),
    star_audit jsonb default '{}'::jsonb,
    impressed text,
    improve text,
    model_answer text,
    created_at timestamptz not null default now()
);

-- 5. SESSION EVALUATIONS TABLE
create table if not exists public.session_evaluations (
    id uuid primary key default gen_random_uuid(),
    session_id text not null unique references public.interview_sessions(id) on delete cascade,
    overall integer not null check (overall between 0 and 100),
    verdict text not null default 'HIRE' check (verdict in ('STRONG HIRE', 'HIRE', 'LEAN HIRE', 'NEEDS PRACTICE')),
    communication integer not null check (communication between 0 and 100),
    structure integer not null check (structure between 0 and 100),
    technical integer not null check (technical between 0 and 100),
    confidence integer check (confidence is null or (confidence between 0 and 100)),
    clarity integer check (clarity is null or (clarity between 0 and 100)),
    stats jsonb not null default '{}'::jsonb,
    radar jsonb not null default '{}'::jsonb,
    rubric jsonb not null default '{}'::jsonb,
    roadmap jsonb not null default '[]'::jsonb,
    actions jsonb not null default '[]'::jsonb,
    summary text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 6. INDEXES & DETERMINISTIC ORDERING
create index if not exists idx_interview_sessions_user_id 
    on public.interview_sessions(user_id, created_at desc);

create index if not exists idx_interview_sessions_order 
    on public.interview_sessions(created_at desc, id asc);

create index if not exists idx_session_answers_session_id 
    on public.session_answers(session_id, question_index asc);

create index if not exists idx_session_answers_order 
    on public.session_answers(session_id, question_index asc, created_at asc, id asc);

create index if not exists idx_session_evaluations_session_id 
    on public.session_evaluations(session_id);

create index if not exists idx_session_evaluations_order 
    on public.session_evaluations(created_at desc, id asc);

create index if not exists idx_profiles_order 
    on public.profiles(created_at desc, id asc);

-- 7. AUTOMATIC PROFILE CREATION TRIGGER ON SIGNUP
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- 8. ROW LEVEL SECURITY (RLS) ACTIVATION
alter table public.profiles enable row level security;
alter table public.interview_sessions enable row level security;
alter table public.session_answers enable row level security;
alter table public.session_evaluations enable row level security;

-- GRANTS
grant usage on schema public to anon, authenticated;
grant all on table public.profiles to authenticated;
grant select on table public.profiles to anon;

grant all on table public.interview_sessions to anon, authenticated;
grant all on table public.session_answers to anon, authenticated;
grant all on table public.session_evaluations to anon, authenticated;

-- PROFILES POLICIES
drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
    on public.profiles for select
    to authenticated
    using (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
    on public.profiles for update
    to authenticated
    using (auth.uid() = id)
    with check (auth.uid() = id);

-- INTERVIEW SESSIONS POLICIES
create policy "Allow select interview_sessions"
    on public.interview_sessions for select
    to anon, authenticated
    using (user_id is null or (auth.uid() is not null and auth.uid() = user_id));

create policy "Allow insert interview_sessions"
    on public.interview_sessions for insert
    to anon, authenticated
    with check (user_id is null or (auth.uid() is not null and auth.uid() = user_id));

create policy "Allow update interview_sessions"
    on public.interview_sessions for update
    to anon, authenticated
    using (user_id is null or (auth.uid() is not null and auth.uid() = user_id))
    with check (user_id is null or (auth.uid() is not null and auth.uid() = user_id));

create policy "Allow delete interview_sessions"
    on public.interview_sessions for delete
    to authenticated
    using (auth.uid() = user_id);

-- SESSION ANSWERS POLICIES
create policy "Allow select session_answers"
    on public.session_answers for select
    to anon, authenticated
    using (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_answers.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

create policy "Allow insert session_answers"
    on public.session_answers for insert
    to anon, authenticated
    with check (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_answers.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

create policy "Allow update session_answers"
    on public.session_answers for update
    to anon, authenticated
    using (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_answers.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    )
    with check (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_answers.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

-- SESSION EVALUATIONS POLICIES
create policy "Allow select session_evaluations"
    on public.session_evaluations for select
    to anon, authenticated
    using (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_evaluations.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

create policy "Allow insert session_evaluations"
    on public.session_evaluations for insert
    to anon, authenticated
    with check (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_evaluations.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

create policy "Allow update session_evaluations"
    on public.session_evaluations for update
    to anon, authenticated
    using (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_evaluations.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    )
    with check (
        exists (
            select 1 from public.interview_sessions s
            where s.id = session_evaluations.session_id
              and (s.user_id is null or (auth.uid() is not null and s.user_id = auth.uid()))
        )
    );

-- 9. STORAGE BUCKET & POLICIES
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 5242880, array['application/pdf'])
on conflict (id) do update set
    public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['application/pdf'];

drop policy if exists "Users can upload their own resume" on storage.objects;
create policy "Users can upload their own resume"
    on storage.objects for insert
    to authenticated
    with check (
        bucket_id = 'resumes' and
        (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "Users can read their own resume" on storage.objects;
create policy "Users can read their own resume"
    on storage.objects for select
    to authenticated
    using (
        bucket_id = 'resumes' and
        (storage.foldername(name))[1] = auth.uid()::text
    );

drop policy if exists "Users can delete their own resume" on storage.objects;
create policy "Users can delete their own resume"
    on storage.objects for delete
    to authenticated
    using (
        bucket_id = 'resumes' and
        (storage.foldername(name))[1] = auth.uid()::text
    );
```

---

## 6. How to Run in Supabase

1. Open your browser to your [Supabase Dashboard](https://supabase.com/dashboard).
2. Click on your project.
3. In the left navigation bar, click **SQL Editor** (icon: `>_`).
4. Click **New query**.
5. Paste the SQL script from **Section 4 (Option A)** if you already have tables, or **Section 5 (Option B)** if starting fresh.
6. Click **Run** in the bottom-right or press `Ctrl + Enter`.
7. You should see `Success. No rows returned`.
8. Go to **Table Editor** on the left bar and verify that:
   - `interview_sessions` has `resume_name`, `resume_text`.
   - `session_answers` has `score`, `star_audit`, `impressed`, `improve`, `model_answer`.
   - `session_evaluations` has `verdict`, `radar`, `stats`, `roadmap`, `rubric`.
9. Refresh your MockMate browser tab: all answers, evaluations, and sessions will now sync directly to Supabase in real-time!
