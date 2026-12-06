# MockMate AI — Comprehensive Project & Architecture Documentation

> **System Name:** MockMate AI — Intelligent Technical & Behavioral Mock Interview Platform  
> **Documentation Version:** 2.1.0  
> **Last Updated:** November 2026  
> **Primary Runtime:** Cloud-to-Local Hybrid (FastAPI + Groq / Gemini + Local Ollama + Supabase PostgreSQL + Static Web Frontend)  

---

## 1. Project Overview

### 1.1 What is MockMate AI?
**MockMate AI** is an enterprise-grade, browser-native AI interview preparation platform designed to simulate realistic, high-fidelity technical, behavioral, and system design interviews. 

Unlike traditional interview prep sites that rely on static question lists or rigid question-and-answer chatbots, MockMate AI features a dynamic **`MockMateAIEngine`** backed by a **Cloud-to-Local Fallback Router**:
- **Active Listening:** Evaluates the candidate's responses in real time, acknowledging their direct statements or questions.
- **STAR Methodology Audits:** Diagnoses answers across Situation, Task, Action, and Result dimensions.
- **Spoken Conversational Tone:** Keeps interview responses concise (< 40 words) and voice-ready, asking one focused follow-up question at a time without tutor hand-holding or unsolicited hints.
- **FAANG Hiring Committee Evaluations:** Delivers post-session executive feedback packets complete with hiring verdicts (`STRONG HIRE`, `HIRE`, `LEAN HIRE`, `NEEDS PRACTICE`), 6-axis competency radar metrics, Staff Engineer reference answers, and personalized 7-day action sprint roadmaps.

### 1.2 Core Pillars
1. **Realistic Interview Simulation:** One question at a time, authentic conversational demeanor, no artificial praise, and natural voice playback.
2. **Multi-Modal Input:**
   - **Text Mode:** Structured keyboard input with live STAR chip guides (<kbd>Situation</kbd>, <kbd>Task</kbd>, <kbd>Action</kbd>, <kbd>Result</kbd>).
   - **Voice Mode:** Real-time microphone audio visualizer via Web Audio API (`AudioContext`, `AnalyserNode`) and live browser Speech-to-Text (`SpeechRecognition`).
   - **ChatGPT-Style Message Actions:** Inline `[ 📋 Copy ]` and `[ ✏️ Edit Prompt ]` controls on AI bubbles, plus inline `[ ✏️ Edit ]` and `[ 📋 Copy ]` on candidate answers.
3. **Resilient Dual-Mode Architecture:**
   - **Cloud Mode:** Sub-second inference via Groq Cloud (`llama-3.3-70b-versatile` in ~400ms) with Google Gemini (`gemini-1.5-flash`) as cloud backup.
   - **Offline Mode:** Zero-command local CPU fallback via Ollama (`qwen2.5:1.5b` pre-warmed in RAM, responding in ~3.5s) and instant 0ms heuristic safety net (`call_local_adaptive`).
4. **Transparent Evaluation & Executive Reporting:** Question-by-question scoring (0–100), STAR audit breakdown, strengths/improvement critiques, Staff model answers, and unlocked multi-page client-side vector PDF generation via `jsPDF`.
5. **Universal Dark/Light Theme System:** Flawless high-contrast dark theme across all pages with persistent `localStorage` synchronization.

---

## 2. End-to-End System Architecture

```mermaid
flowchart TD
    subgraph Candidate["Candidate (Browser Interface)"]
        AuthView["register.html / login.html"]
        Landing["index.html (Features & Mascot)"]
        SetupView["setup.html (Role, Level, JD, Resume)"]
        InterviewRoom["interview.html (Live Audio, Text, STAR Chips)"]
        FeedbackReport["feedback.html (Verdict, Radar, 7-Day Sprint, PDF)"]
        UserDashboard["dashboard.html (History, Metrics, Drills)"]
    end

    subgraph BackendGateway["FastAPI Backend Server (Python 3.10+ - Port 3000)"]
        Router["Cloud-to-Local Fallback Router (/api/chat, /api/evaluate)"]
        StaticServer["StaticFiles Host (HTML/CSS/JS Assets)"]
        Prewarmer["Ollama Pre-warmer (keep_alive: 60m)"]
    end

    subgraph CloudAI["Cloud AI Tier"]
        GroqLLM["Groq Llama-3.3-70B (~400ms)"]
        GroqEval["Groq Qwen-3.8-27B (FAANG Evaluation JSON)"]
        GroqWhisper["Groq Whisper Large v3 Turbo (STT)"]
        GeminiFlash["Google Gemini 1.5/2.5 Flash (Backup)"]
    end

    subgraph LocalAI["Local Edge AI (localhost:11434)"]
        OllamaEngine["Ollama Runtime (4-Thread CPU Optimized)"]
        QwenLocal["qwen2.5:1.5b (3.5s Local Inference)"]
        LlamaLocal["llama3.2:3b (Offline Deep Reasoning)"]
        AdaptiveNet["Local Adaptive Safety Net (0ms Canned Heuristic)"]
    end

    subgraph SupabaseDB["Supabase Managed Cloud"]
        AuthService["Supabase Auth (JWT & Sessions)"]
        Postgres["PostgreSQL 15+ (Profiles, Sessions, Answers, Evaluations)"]
        StorageBucket["Storage: 'resumes' Bucket"]
    end

    AuthView -->|Sign Up / In| AuthService
    AuthService -->|1:1 Cascade| Postgres
    SetupView -->|Initialize Session| Postgres
    InterviewRoom -->|POST /api/chat| Router
    FeedbackReport -->|POST /api/evaluate| Router
    InterviewRoom -->|Client SDK Sync| Postgres
    FeedbackReport -->|Client SDK Sync| Postgres
    UserDashboard -->|Fetch History & Stats| Postgres

    Router -->|Primary Cloud| GroqLLM
    Router -->|Cloud Backup| GeminiFlash
    Router -->|Offline / Fallback| OllamaEngine
    OllamaEngine --> QwenLocal
    OllamaEngine --> LlamaLocal
    Router -->|Timeout Safeguard| AdaptiveNet
```

### 2.1 Page Breakdown

| Page File | Purpose & Key Features |
|---|---|
| [`index.html`](file:///c:/MockMate/index.html) | Modern glassmorphic landing page featuring animated interactive mascot (`mascot.js`), dark/light theme toggle, and GSAP scroll animations. |
| [`login.html`](file:///c:/MockMate/login.html) & [`register.html`](file:///c:/MockMate/register.html) | Clean user authentication powered by Supabase Auth (email/password), animated SVG mascot, and automatic profile creation. |
| [`setup.html`](file:///c:/MockMate/setup.html) | Multi-step interview customization wizard: target role, seniority level (Junior to Staff), format (Technical, Behavioral, System Design), persona, focus skill tags, job description, and optional resume upload. |
| [`interview.html`](file:///c:/MockMate/interview.html) | The live interview room: real-time conversational thread, typing simulation, Web Audio frequency waveform visualizer, Web Speech continuous STT, in-browser TTS audio playback button, ChatGPT-style Copy/Edit action bars, scratchpad notes, session timer, and graceful exit modal. |
| [`feedback.html`](file:///c:/MockMate/feedback.html) | Executive-grade post-interview evaluation report: FAANG hiring committee verdict, 6-axis radar competency chart, 7-day sprint action roadmap with day-wise progress checkboxes, question-by-question scorecards with Staff model answers, and one-click vector PDF export via `jsPDF`. |
| [`dashboard.html`](file:///c:/MockMate/dashboard.html) | Unified candidate portal displaying historical interview sessions, cumulative performance percentages, weak skill tags, quick practice launchers, and direct feedback report replays. |

---

## 3. Comprehensive Technology Stack

### 3.1 Programming Languages

| Layer | Language / Standard | Role & Implementation Details |
|---|---|---|
| **Frontend Markup** | **HTML5** | Semantic structure across all templates, accessible ARIA attributes, SVG vector definitions. |
| **Frontend Styling** | **CSS3** | Modern vanilla CSS with design tokens, glassmorphism (`backdrop-filter: blur(16px)`), CSS Grid, Flexbox, keyframe animations, and `html[data-theme="dark"]` themes. |
| **Frontend Scripting**| **JavaScript (ES6+)** | Native vanilla JS: Classes, Async/Await, Canvas API, Web Audio API (`AudioContext`, `AnalyserNode`), Web Speech API (`SpeechRecognition`, `SpeechSynthesis`), and AbortController timeout management. |
| **Backend Service** | **Python (3.10+)** | Core server runtime hosting the FastAPI router, asynchronous task orchestration, Pydantic schemas, and heuristic engines. |
| **Database** | **SQL (PostgreSQL 15+)** | Cloud relational database hosted on Supabase; relational schemas, foreign key cascades, triggers, and Row Level Security (RLS) policies. |

---

### 3.2 Libraries, Frameworks & CDNs

| Library / Tool | Version / Source | Purpose in MockMate AI |
|---|---|---|
| **FastAPI** | `0.110.0+` | Asynchronous Python web framework powering the backend API gateway and static file server. |
| **Uvicorn** | `0.28.0+` | Lightning-fast ASGI production web server running on port `3000`. |
| **Pydantic** | `v2.x` | Strict data schema validation (`ChatRequest`, `EvaluateRequest`, `TurnHistory`, `AnswerItem`). |
| **HTTPX** | `0.27.0+` | Asynchronous HTTP client with connection pooling and timeouts for external LLM calls. |
| **python-dotenv** | `1.0.0+` | Environment configuration management reading `.env` credentials and runtime flags. |
| **Supabase JS Client**| `v2.x` (CDN) | Browser database queries, user authentication sessions, and storage interactions. |
| **jsPDF** | `2.5.1` (CDN) | Client-side vector PDF generation that compiles and exports the multi-page Executive Candidate Feedback Report directly in the browser. |
| **Canvas Confetti** | `1.9.3` (CDN) | Celebratory particle confetti triggered on the feedback page for interview scores $\ge 75\%$. |
| **GSAP & ScrollTrigger**| `3.12.7` (CDN) | High-performance animation engine powering smooth page transitions, floating decorative mesh, and interactive mascot physics. |
| **Bootstrap** | `5.3.8` (CDN) | Baseline responsive grid utilities and modal helpers. |
| **Bootstrap Icons** | `1.13.1` (CDN) | Vector UI icon set for action buttons, status badges, mode switches, and indicators. |
| **Google Fonts** | Inter & JetBrains Mono | **Inter** for clean interface typography; **JetBrains Mono** for technical code and telemetry pills. |

---

### 3.3 Artificial Intelligence & LLM Router

MockMate AI features an automated **4-tier prioritized fallback pipeline**:

| Tier | Engine / Provider | Model | Latency | Role |
|:---:|---|---|:---:|---|
| **1** | **Groq Cloud API** | `llama-3.3-70b-versatile` | **~400ms** | Primary cloud conversational interviewer brain. Produces concise (< 40 words) context-aware follow-ups. |
| **1b** | **Groq Cloud API** | `qwen/qwen3.8-27b` | **~2.5s** | FAANG Principal Hiring Committee evaluation engine. Generates comprehensive JSON feedback reports. |
| **2** | **Google Gemini API** | `gemini-1.5-flash` / `2.5-flash` | **~1.2s** | Secondary cloud fallback providing multi-modal reasoning and backup question generation. |
| **3** | **Local Ollama** | `qwen2.5:1.5b` | **~3.5s** | High-speed local CPU inference model (986 MB). Pre-warmed with `keep_alive: "60m"` and optimized with 4 CPU threads. |
| **3b** | **Local Ollama** | `llama3.2:3b` | **~18s** | High-capacity offline reasoning model (2.6 GB uncompressed) for deep technical analysis. |
| **4** | **Local Adaptive Safety Net** | Rule-Based Heuristic | **0ms** | Zero-dependency heuristic pattern-matcher (`call_local_adaptive`) ensuring MockMate never fails even with no network and no LLM running. |

---

### 3.4 Speech, Audio & Voice Stack

| Feature | Technology | Description |
|---|---|---|
| **Speech-to-Text (STT)** | **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) | In-browser live speech recognition transcribing candidate answers directly to the transcript box. |
| **Cloud Speech Transcription** | **Groq Whisper API** (`whisper-large-v3-turbo`) | Neural speech recognition for high-accuracy audio blob processing. |
| **Audio Waveform Visualizer** | **Web Audio API** (`AudioContext`, `AnalyserNode`, HTML5 Canvas) | Live microphone audio visualizer rendering dynamic emerald frequency bars. |
| **Text-to-Speech (TTS)** | **Web Speech Synthesis API** (`SpeechSynthesis`, `SpeechSynthesisUtterance`) | In-browser speech synthesis voicing questions with natural pacing. |
| **Mascot Audio FX** | **HTML5 Audio API** (`Audio()`) | Audio clips for mascot introductions and interactive feedback (`mascot-hello.mp3`). |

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
        text avatar_url
        text target_role
        text target_level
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
        text resume_name
        text resume_text
        text resume_url
        boolean voice
        integer duration_sec
        integer total
        text retry_of FK
        text notes
        timestamptz created_at
        timestamptz updated_at
    }

    session_answers {
        uuid id PK
        text session_id FK
        integer question_index
        text q
        text a
        text mode
        integer score
        jsonb star_audit
        text impressed
        text improve
        text model_answer
        timestamptz created_at
    }

    session_evaluations {
        uuid id PK
        text session_id FK
        text verdict
        integer overall_score
        text executive_summary
        jsonb stats
        jsonb radar
        jsonb roadmap
        jsonb question_feedback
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
| `avatar_url` | `text` | `NULLABLE` | Optional profile image URL. |
| `target_role` | `text` | `NULLABLE` | Desired job role title. |
| `target_level` | `text` | `NULLABLE` | Desired seniority level. |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Exact timestamp when the account profile was created. |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Timestamp of the most recent profile modification. |

---

### 4.3 Table: `public.interview_sessions`
Stores interview configuration, runtime telemetry, linked documents, and state.

| Column Name | Data Type | Constraints & Defaults | Description & Usage |
|---|---|---|---|
| `id` | `text` | `PRIMARY KEY` | Custom human-readable session ID generated on frontend (e.g. `'sm3s7a9q2'`). |
| `user_id` | `uuid` | `NULLABLE`, references `public.profiles(id)` `ON DELETE CASCADE` | Foreign key linking the session to the authenticated candidate. Retains nullability for guest practice runs. |
| `role` | `text` | `NOT NULL` | Target job title chosen during setup (e.g. `'Frontend Developer'`, `'Backend Engineer'`). |
| `level` | `text` | `NULLABLE` | Candidate seniority level (e.g. `'Junior (1–3 Yrs)'`, `'Senior'`). |
| `type` | `text` | `NULLABLE` | Interview format (e.g. `'Technical'`, `'Behavioral'`, `'System Design'`). |
| `persona` | `text` | `NULLABLE` | AI interviewer demeanor (e.g. `'Direct & Technical'`, `'Supportive & Coaching'`). |
| `session_length`| `integer` | `DEFAULT 30` | Target interview duration in minutes. |
| `focus_areas` | `text[]` | `DEFAULT '{}'::text[]` | Array of technical focus topic chips selected in setup. |
| `job_description`| `text` | `NULLABLE` | Target job description pasted by candidate to steer questioning. |
| `resume_name` | `text` | `NULLABLE` | Original filename of uploaded resume document. |
| `resume_text` | `text` | `NULLABLE` | Extracted resume text content used by AI interviewer. |
| `resume_url` | `text` | `NULLABLE` | File path in the Supabase `'resumes'` storage bucket. |
| `voice` | `boolean` | `DEFAULT false` | Flag indicating whether the candidate utilized voice mode. |
| `duration_sec` | `integer` | `DEFAULT 0` | Total elapsed duration of the interview in seconds. |
| `total` | `integer` | `DEFAULT 8` | Total number of planned questions for this interview round. |
| `retry_of` | `text` | `NULLABLE`, references `public.interview_sessions(id)` | Self-referencing foreign key linking a retry drill to its parent session. |
| `notes` | `text` | `NULLABLE` | Private scratchpad notes taken by candidate in the sidebar. |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Timestamp when the interview session was initialized. |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Timestamp of last modification. |

---

### 4.4 Table: `public.session_answers`
Stores all questions, candidate responses, STAR methodology audits, and Staff model answers.

| Column Name | Data Type | Constraints & Defaults | Description & Usage |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Unique primary key for the answer record. |
| `session_id` | `text` | `NOT NULL`, references `public.interview_sessions(id)` `ON DELETE CASCADE` | Foreign key linking the answer to its parent interview session. |
| `question_index`| `integer` | `NOT NULL DEFAULT 1` | 1-based sequential index representing the question turn order (1, 2, 3, ...). |
| `q` | `text` | `NOT NULL` | The exact question formulated by the AI interviewer. |
| `a` | `text` | `NOT NULL DEFAULT ''` | The candidate's response (typed text or speech-to-text transcript). |
| `mode` | `text` | `DEFAULT 'text'` | Input modality utilized (`'text'` or `'voice'`). |
| `score` | `integer` | `NULLABLE`, `CHECK (score BETWEEN 0 AND 100)` | Individual question score (0–100). |
| `star_audit` | `jsonb` | `DEFAULT '{}'::jsonb` | Evaluated STAR components: `{"s": bool, "t": bool, "a": bool, "r": bool}`. |
| `impressed` | `text` | `NULLABLE` | Specific strengths and what impressed the interviewer. |
| `improve` | `text` | `NULLABLE` | Targeted actionable advice to elevate score. |
| `model_answer` | `text` | `NULLABLE` | FAANG Staff Engineer exemplar reference answer. |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Exact timestamp when the candidate submitted their answer. |

---

### 4.5 Table: `public.session_evaluations`
Stores comprehensive performance evaluations, FAANG committee verdict, 6-axis radar metrics, and 7-day action sprint roadmap.

| Column Name | Data Type | Constraints & Defaults | Description & Usage |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Unique primary key for the evaluation record. |
| `session_id` | `text` | `NOT NULL UNIQUE`, references `public.interview_sessions(id)` `ON DELETE CASCADE` | 1-to-1 foreign key linking the evaluation to the session. |
| `verdict` | `text` | `NULLABLE` | Executive hiring verdict (`'STRONG HIRE'`, `'HIRE'`, `'LEAN HIRE'`, `'NEEDS PRACTICE'`). |
| `overall_score` | `integer` | `NULLABLE`, `CHECK (overall_score BETWEEN 0 AND 100)` | Primary composite readiness score (0–100%). |
| `executive_summary`| `text` | `NULLABLE` | Concise 2–3 sentence executive summary of strengths and primary growth opportunity. |
| `stats` | `jsonb` | `DEFAULT '{}'::jsonb` | Assessment metrics: `{"star_score": 85, "clarity_index": 90, "tech_depth": 86}`. |
| `radar` | `jsonb` | `DEFAULT '{}'::jsonb` | 6-axis matrix: `{"technical_depth": 86, "star_adherence": 85, "conciseness": 88, ...}`. |
| `roadmap` | `jsonb` | `DEFAULT '[]'::jsonb` | 7-day sprint action items: `[{"day": 1, "title": "...", "desc": "...", "tag": "...", "done": false}]`. |
| `question_feedback`| `jsonb` | `DEFAULT '[]'::jsonb` | Detailed breakdown array per question with scores and model answers. |
| `overall` | `integer` | `NULLABLE` | Legacy score compatibility mirror. |
| `communication` | `integer` | `NULLABLE` | Rubric score assessing vocabulary, brevity, and delivery. |
| `structure` | `integer` | `NULLABLE` | Rubric score assessing narrative arc and STAR adherence. |
| `technical` | `integer` | `NULLABLE` | Rubric score assessing technical depth and trade-off justification. |
| `confidence` | `integer` | `NULLABLE` | Rubric score assessing delivery composure and conviction. |
| `clarity` | `integer` | `NULLABLE` | Directness and articulateness score. |
| `actions` | `jsonb` | `DEFAULT '[]'::jsonb` | Structured array of legacy prioritized recommendations. |
| `summary` | `text` | `NULLABLE` | Paragraph-length qualitative overview. |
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

All database tables have PostgreSQL Row Level Security (RLS) enabled to ensure strict multi-tenant isolation alongside frictionless guest practice:

1. **`public.profiles`:**
   - Authenticated users can only read, insert, and update their own profile (`auth.uid() = id`).
2. **`public.interview_sessions`:**
   - Authenticated users have full CRUD access over their own sessions (`auth.uid() = user_id`).
   - Guest practice sessions (`user_id IS NULL`) are permitted to insert and read matching records by `session_id`.
3. **`public.session_answers` & `public.session_evaluations`:**
   - Scoped through the parent `interview_sessions` record:
     ```sql
     EXISTS (
         SELECT 1 FROM public.interview_sessions
         WHERE interview_sessions.id = session_answers.session_id
           AND (interview_sessions.user_id = auth.uid() OR interview_sessions.user_id IS NULL)
     )
     ```
   - Guarantees zero runtime 401/403 authorization crashes during live interviews or feedback generation.

---

## 6. Environment Configuration & Runtime Files

| File | Purpose & Usage |
|---|---|
| [**`.env`**](file:///c:/MockMate/.env) | Server configuration managing cloud API keys (`GROQ_API_KEY`, `GEMINI_API_KEY`), offline toggle (`OFFLINE_MODE`), and local model (`OLLAMA_MODEL=qwen2.5:1.5b`). |
| [**`env.js`**](file:///c:/MockMate/env.js) | Client-side environment loader providing Supabase connection parameters and API fallbacks for standalone static hosting. |
| [**`supabase-client.js`**](file:///c:/MockMate/supabase-client.js) | Initializes the singleton `window.mockmateSupabase` client with automatic auth session persistence. |
| [**`Start-MockMate.bat`**](file:///c:/MockMate/Start-MockMate.bat) | Windows one-click startup launcher that boots the FastAPI server (`python server.py`) and opens `http://localhost:3000` in the default browser. |
| [**`Open-MockMate-Login.bat`**](file:///c:/MockMate/Open-MockMate-Login.bat) | Convenience script opening the authentication screen directly in the default browser. |

---

## 7. Project Summary & Quick Reference

MockMate AI delivers a production-grade mock interview experience combining:
- **Zero-Latency Static Frontend:** Pure modern HTML/CSS/JS with zero build steps or heavyweight dependencies.
- **Cognitive AI Interview Engine:** Full conversational context memory, adaptive follow-ups, and natural spoken transitions.
- **Cloud-to-Local Hybrid AI:** Sub-second Groq cloud inference with instant 3.5s CPU Ollama offline fallback.
- **Relational Cloud Persistence:** Complete Supabase database schema tracking user profiles, session parameters, granular question-and-answer transcripts, and FAANG hiring evaluations.
- **Client-Side Executive PDF Reports:** Unlocked professional reports generated directly in the browser via `jsPDF`.
