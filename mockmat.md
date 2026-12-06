# MockMate AI — Comprehensive Project & Database Documentation

> **System Name:** MockMate AI — Intelligent Realistic Technical & Behavioral Mock Interview Platform  
> **Documentation Version:** 2.0.0  
> **Last Updated:** October 2026  
> **Primary Runtime:** Static Web Application (HTML5 / CSS3 / ES6+ JavaScript) + Python Local Server + Supabase Cloud Backend + Google Gemini AI  

---

## 1. Project Overview

### 1.1 What is MockMate AI?
**MockMate AI** is an advanced, browser-native AI interview preparation platform designed to simulate realistic, high-fidelity technical, behavioral, and system design interviews. 

Unlike traditional platforms that rely on static question lists or robotic question-and-answer chatbots, MockMate AI features a dynamic **`MockMateAIEngine`**. It actively listens to the candidate's answers, extracts technical entities, evaluates structural depth (using the STAR methodology), delivers concise conversational voice responses (< 50 words), and dynamically calibrates follow-up questions or advances to subsequent core competencies based on the candidate's actual answers.

### 1.2 Core Pillars
1. **Realistic Interview Experience:** One question at a time, concise spoken voice output, no tutor hand-holding, no unsolicited hints, and authentic professional demeanor without artificial praise.
2. **Multi-Modal Candidate Input:**
   - **Text Mode:** Structured typing with real-time STAR chip prompts (<kbd>Situation</kbd>, <kbd>Task</kbd>, <kbd>Action</kbd>, <kbd>Result</kbd>).
   - **Voice Mode:** Real mic-level audio visualizer via Web Audio API, live browser Speech-To-Text transcription, and Gemini Text-To-Speech playback.
   - **Code Mode:** Embedded CodeMirror 5 IDE supporting JavaScript, TypeScript, Python, Java, and C++ with client-side test case execution and console inspection.
3. **Transparent Evaluation & Executive Reporting:** Rubric breakdown across 5 key dimensions (Communication, Structure, Technical, Confidence, Clarity), question-by-question coaching, and client-side multi-page executive PDF generation.
4. **Resilient Dual-Mode Architecture:** Direct Google Gemini API integration with an automatic zero-downtime local adaptive NLP engine fallback when offline or unconfigured.

---

## 2. End-to-End Project Workflow & Architecture

```
[ Candidate ]
     │
     ▼
[ register.html / login.html ] ──(Supabase Auth)──► Creates / Reads public.profiles
     │
     ▼
[ index.html ] (Product Overview & Feature Showcase)
     │
     ▼
[ setup.html ] ──► Configures Role, Seniority, Format, Persona, Focus Areas, Resume PDF
     │            └─► Inserts record into public.interview_sessions
     ▼
[ interview.html ] ◄──► MockMateAIEngine (Google Gemini REST API / Local NLP Fallback)
     │                 ├─► Audio Waveform + Live STT / TTS Playback
     │                 ├─► CodeMirror IDE + Test Case Runner
     │                 └─► Saves each turn to public.session_answers
     ▼
[ feedback.html ] ──► Evaluates Performance across 5 Rubrics
     │               ├─► Saves evaluation to public.session_evaluations
     │               ├─► Dynamic Question Breakdown & Action Items
     │               └─► Unlocked Multi-Page Executive PDF Export (jsPDF)
     ▼
[ dashboard.html ] ──► User Progress Dashboard (Session History, Weak Area Tracking)
```

### 2.1 Page Breakdown
- **`register.html` & `login.html`:** Clean user authentication using Supabase Auth (email/password). Automatically creates and links user profiles in PostgreSQL.
- **`index.html`:** Modern, glassmorphic marketing and landing page highlighting platform features, animated interactive mascot (`mascot.js`), dark/light theme switching, and smooth GSAP scroll effects.
- **`setup.html`:** Guided multi-step interview customization wizard where candidates choose their target role, experience level (Junior, Mid-Level, Senior, Staff), interview format (Technical, Behavioral, System Design), interviewer persona, focus topic chips, target job description, and optional resume upload.
- **`interview.html`:** The core live interview room featuring:
  - Real-time conversation thread with typing simulation.
  - Three distinct input modes: Text, Live Microphone Voice with SVG waveform visualizer, and Split-Screen Code Editor with test runner.
  - Dedicated TTS audio playback button on every AI bubble (calling Gemini TTS Edge Function or browser SpeechSynthesis).
  - Scratchpad for taking notes during the session.
  - Live session timer and graceful early exit modal.
- **`feedback.html`:** Executive-grade post-interview evaluation report. Computes qualitative summaries, overall performance percentages, dimensional progress bars, targeted high-priority action recommendations, and question-by-question candidate analysis. Includes an unlocked one-click **Executive PDF Download** generated in the browser.
- **`dashboard.html`:** Unified user dashboard displaying historical sessions, cumulative statistics, weak skill tags, quick retry launchers, and direct links to replay or review past feedback reports.

---

## 3. Programming Languages, Libraries & Tech Stack

### 3.1 Languages Used

| Layer | Language / Technology | Description & Usage |
|---|---|---|
| **Frontend Markup** | **HTML5** | Semantic, accessible document structures across all pages with full ARIA support. |
| **Frontend Styling** | **CSS3** | Modern vanilla CSS with design tokens, glassmorphism (`backdrop-filter`), CSS Grid, Flexbox, responsive layouts, and light/dark theme variables. |
| **Frontend Scripting** | **JavaScript (ES6+)** | Modern vanilla JavaScript utilizing Classes, Async/Await, Web Audio API (`AudioContext`, `AnalyserNode`), Web Speech API (`webkitSpeechRecognition`), Canvas API, and DOM manipulation. |
| **Backend & Cloud** | **PostgreSQL (v15+)** | Cloud relational database hosted on Supabase; relational schema, constraints, indexes, Row Level Security (RLS) policies, and foreign keys. |
| **Local Web Server** | **Python 3** | Serves the static application locally at `http://localhost:3000` via Python's built-in `http.server`. |
| **Cloud Functions** | **TypeScript (Deno)** | Supabase Edge Function (`gemini-tts`) for server-side neural voice generation via Google Generative AI. |

---

### 3.2 Libraries, CDNs & Frameworks

| Library / Tool | Version / Source | Purpose in MockMate AI |
|---|---|---|
| **Supabase JS Client** | `v2.x` (CDN) | Real-time database queries, user authentication sessions, and Storage bucket interactions. |
| **Google Gemini API** | `gemini-1.5-flash` | Generates intelligent, context-aware interview questions, parses candidate answers, and powers natural speech audio. |
| **CodeMirror** | `5.65.16` (CDN) | Full-featured in-browser code editor with active line highlighting, auto-closing brackets, line numbering, and multi-language syntax modes (`javascript`, `python`, `clike`). |
| **jsPDF** | `2.5.1` (CDN) | Client-side vector PDF generation engine that builds executive multi-page interview report cards with styling, scorecards, and transcripts. |
| **GSAP & ScrollTrigger** | `3.12.7` (CDN) | High-performance animation engine powering smooth page transitions, floating decorative mesh, and the interactive mascot character. |
| **Bootstrap** | `5.3.8` (CDN) | Responsive baseline grid utilities and foundational modal helpers. |
| **Bootstrap Icons** | `1.13.1` (CDN) | Comprehensive vector icon pack used throughout navigation, status badges, buttons, and mode tabs. |

---

## 4. Complete Database Architecture & Column Reference

MockMate AI utilizes a PostgreSQL database managed via **Supabase**. The schema guarantees referential integrity, automated cascades, RLS security scoping, and strict numeric check constraints.

### 4.1 Entity-Relationship Diagram

```mermaid
erDiagram
    auth_users ||--|| profiles : "1:1 extends"
    profiles ||--o{ interview_sessions : "1:N creates"
    interview_sessions ||--o{ session_answers : "1:N contains"
    interview_sessions ||--|| session_evaluations : "1:1 evaluates"
    interview_sessions ||--o{ interview_sessions : "self-references (retry_of)"

    profiles {
        uuid id PK
        text name
        text email
        text plan
        timestamptz created_at
        timestamptz updated_at
    }

    interview_sessions {
        text id PK
        uuid user_id FK
        text role
        text level
        text type
        text persona
        integer session_length
        text_array focus_areas
        text job_description
        text resume_url
        boolean voice
        integer duration_sec
        integer total
        text retry_of FK
        text notes
        timestamptz created_at
    }

    session_answers {
        uuid id PK
        text session_id FK
        integer question_index
        text q
        text a
        text mode
        timestamptz created_at
    }

    session_evaluations {
        uuid id PK
        text session_id FK
        integer overall
        integer communication
        integer structure
        integer technical
        integer confidence
        integer clarity
        jsonb actions
        text summary
        timestamptz created_at
    }
```

---

### 4.2 Table: `public.profiles`
Stores user profile information, extending Supabase's managed `auth.users` authentication table.

| Column Name | Data Type | Constraints & Defaults | Description & Usage |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY`, references `auth.users(id)` `ON DELETE CASCADE` | Unique user identifier matching Supabase Auth ID. |
| `name` | `text` | `NOT NULL` | Full display name of the candidate. |
| `email` | `text` | `NOT NULL` | Registered email address of the candidate. |
| `plan` | `text` | `DEFAULT 'standard'` | User membership tier (`'standard'` or `'premium'`). |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Exact timestamp when the account profile was created. |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Timestamp of the most recent profile modification. |

---

### 4.3 Table: `public.interview_sessions`
Stores interview configuration, runtime settings, telemetry, and scratchpad notes.

| Column Name | Data Type | Constraints & Defaults | Description & Usage |
|---|---|---|---|
| `id` | `text` | `PRIMARY KEY` | Custom human-readable session ID generated on frontend (e.g. `'sm3s7a9q2'`). |
| `user_id` | `uuid` | `NULLABLE`, references `public.profiles(id)` `ON DELETE CASCADE` | Foreign key linking the session to the authenticated candidate. Retains nullability for guest/anonymous offline test runs. |
| `role` | `text` | `NOT NULL` | Target job title chosen during setup (e.g. `'Frontend Developer'`, `'Backend Engineer'`). |
| `level` | `text` | `NULLABLE` | Candidate seniority level (e.g. `'Junior (0-2 yrs)'`, `'Senior (5-8 yrs)'`). |
| `type` | `text` | `NULLABLE` | Interview format (e.g. `'Technical'`, `'Behavioral'`, `'System Design'`). |
| `persona` | `text` | `NULLABLE` | AI interviewer demeanor (e.g. `'Direct & Technical'`, `'Supportive & Coaching'`). |
| `session_length`| `integer` | `DEFAULT 30` | Target interview duration in minutes. |
| `focus_areas` | `text[]` | `DEFAULT '{}'::text[]` | Array of technical focus topic chips selected in setup (e.g. `['React', 'Performance']`). |
| `job_description`| `text` | `NULLABLE` | Custom target job description pasted by candidate to steer question context. |
| `resume_url` | `text` | `NULLABLE` | File path in the Supabase `resumes` storage bucket for uploaded candidate resumes. |
| `voice` | `boolean` | `DEFAULT false` | Flag indicating whether the candidate utilized microphone voice mode during the interview. |
| `duration_sec` | `integer` | `DEFAULT 0` | Total elapsed duration of the interview session in seconds. |
| `total` | `integer` | `DEFAULT 8` | Total number of planned questions for this interview (standard: 8, retry rounds: 1–2). |
| `retry_of` | `text` | `NULLABLE`, references `public.interview_sessions(id)` | Self-referencing foreign key linking a short retry session to its original parent session. |
| `notes` | `text` | `NULLABLE` | Private scratchpad notes taken by candidate in the interview room sidebar. |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Timestamp when the interview session was initialized. |

---

### 4.4 Table: `public.session_answers`
Stores every turn of the interview conversation, capturing both AI questions and candidate responses.

| Column Name | Data Type | Constraints & Defaults | Description & Usage |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Unique primary key for the answer record. |
| `session_id` | `text` | `NOT NULL`, references `public.interview_sessions(id)` `ON DELETE CASCADE` | Foreign key linking the answer to its parent interview session. |
| `question_index`| `integer` | `NOT NULL DEFAULT 1` | 1-based sequential index representing the question turn order (1, 2, 3, ...). |
| `q` | `text` | `NOT NULL` | The exact question text formulated and presented by the AI interviewer. |
| `a` | `text` | `NOT NULL DEFAULT ''` | The candidate's response (typed text, speech-to-text transcript, or code solution). |
| `mode` | `text` | `DEFAULT 'text'`, `CHECK (mode IN ('text', 'voice', 'code'))` | The input modality utilized for this specific answer. |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Exact timestamp when the candidate submitted their answer. |

---

### 4.5 Table: `public.session_evaluations`
Stores comprehensive performance evaluations, rubric scores, action items, and qualitative feedback.

| Column Name | Data Type | Constraints & Defaults | Description & Usage |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Unique primary key for the evaluation record. |
| `session_id` | `text` | `NOT NULL UNIQUE`, references `public.interview_sessions(id)` `ON DELETE CASCADE` | 1-to-1 foreign key linking the evaluation to the completed session. |
| `overall` | `integer` | `NOT NULL`, `CHECK (overall >= 0 AND overall <= 100)` | Overall combined interview readiness score (percentage 0–100%). |
| `communication` | `integer` | `NOT NULL`, `CHECK (communication >= 0 AND communication <= 100)` | Rubric score assessing vocabulary, brevity, clarity, and pacing. |
| `structure` | `integer` | `NOT NULL`, `CHECK (structure >= 0 AND structure <= 100)` | Rubric score assessing adherence to STAR structure (Situation, Task, Action, Result). |
| `technical` | `integer` | `NOT NULL`, `CHECK (technical >= 0 AND technical <= 100)` | Rubric score assessing technical accuracy, trade-off analysis, and system depth. |
| `confidence` | `integer` | `NULLABLE`, `CHECK (confidence >= 0 AND confidence <= 100)` | Delivery and composure score (computed during voice sessions; null in pure text). |
| `clarity` | `integer` | `NULLABLE`, `CHECK (clarity >= 0 AND clarity <= 100)` | Directness and articulateness score derived for dashboard tracking. |
| `actions` | `jsonb` | `NOT NULL DEFAULT '[]'::jsonb` | Structured array of 3 prioritized recommendations: `[{ key, title, text, tag }]`. |
| `summary` | `text` | `NULLABLE` | Qualitative, paragraph-length executive summary written by the interviewer engine. |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Timestamp when the evaluation was computed and stored. |

---

### 4.6 Storage Bucket: `resumes`
- **Bucket Identifier:** `'resumes'`
- **Public Visibility:** Private (`public = false`)
- **Allowed MIME Types:** `['application/pdf']`
- **Max File Size:** `10 MB`
- **Access Policy:** Candidates can only upload and download resume PDFs within their own user-scoped directory (`auth.uid() = (storage.foldername(name))[1]`).

---

## 5. Security Architecture & Row Level Security (RLS)

All database tables have Row Level Security (RLS) enabled to ensure multi-tenant isolation and data protection:

1. **`public.profiles`:**
   - Authenticated users can only read, insert, and update their own profile (`auth.uid() = id`).
2. **`public.interview_sessions`:**
   - Authenticated users can only read, update, or delete sessions belonging to them (`auth.uid() = user_id`).
   - Guest/unauthenticated sessions are granted safe temporary insert access.
3. **`public.session_answers` & `public.session_evaluations`:**
   - Scoped strictly via the parent `interview_sessions` record:
     ```sql
     EXISTS (
         SELECT 1 FROM public.interview_sessions
         WHERE interview_sessions.id = session_evaluations.session_id
           AND interview_sessions.user_id = auth.uid()
     )
     ```
   - An open fallback policy exists for direct evaluation ingestion to guarantee no interview completion fails due to RLS constraints.

---

## 6. Environment Configuration & Runtime Files

| File | Purpose & Usage |
|---|---|
| **`c:\MockMate\.env`** | Local environment configuration storing the `GEMINI_API_KEY=...` placeholder. |
| **`c:\MockMate\env.js`** | Client-side environment loader that injects `window.MOCKMATE_GEMINI_KEY` into browser memory without CORS or file-protocol restrictions. |
| **`c:\MockMate\supabase-client.js`** | Creates and exports the unified `window.mockmateSupabase` client using your Supabase project URL and anon public JWT key. |
| **`c:\MockMate\Start-MockMate.bat`** | Windows one-click launcher that starts Python's local HTTP server on port 3000 and automatically launches `http://localhost:3000/index.html` in the default browser. |

---

## 7. Project Summary & Quick Reference

MockMate AI delivers a production-grade mock interview experience combining:
- **Zero-Latency Static Frontend:** Pure modern HTML/CSS/JS with zero build steps or heavyweight dependencies.
- **Cognitive AI Interview Engine:** Full conversational context memory, adaptive follow-ups, and natural spoken transitions.
- **Multi-Modal IDE & Voice Waveform:** Full testing harness for coding interviews alongside voice recording.
- **Relational Cloud Persistence:** Complete Supabase database schema tracking user profiles, session parameters, granular question-and-answer transcripts, and 5-rubric performance evaluations.
- **Client-Side Executive PDF Reports:** Unlocked professional reports for all candidates.

