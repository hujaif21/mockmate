# MockMate AI — Comprehensive Technology Stack & Architecture

> **Document:** `stack.md`  
> **Project Name:** MockMate AI — Intelligent Technical & Behavioral Mock Interview Platform  
> **Version:** 2.0.0  
> **System Architecture:** Cloud-to-Local Hybrid with Zero-Downtime Offline Fallback  

---

## 1. Executive Summary

**MockMate AI** is an enterprise-grade, browser-native AI interview preparation platform designed to simulate realistic, high-fidelity technical, behavioral, and system design interviews. 

The application utilizes a **hybrid dual-engine architecture**:
1. **Cloud-First Execution:** Fast cloud inference using Groq (Llama-3.3-70B / Whisper Turbo) and Google Gemini (1.5 Flash / 2.5 Flash) for sub-second responses.
2. **Local Edge / Offline Execution:** Completely offline fallback via local Ollama (`qwen2.5:1.5b` / `llama3.2:3b`) on CPU alongside an instant zero-dependency heuristic rule-based engine (`call_local_adaptive`).
3. **Cloud Database & Auth:** Managed PostgreSQL on Supabase with Row Level Security (RLS) for authenticated user profiles and guest practice sessions.

---

## 2. End-to-End System Architecture

```mermaid
flowchart TD
    subgraph Client["Frontend Client (Browser - Port 3000)"]
        UI["HTML5 / Modern CSS3 / Glassmorphism"]
        Audio["Web Audio API (Visualizer) + Speech API (STT / TTS)"]
        ClientEngine["interview.js / feedback.js / dashboard.js"]
    end

    subgraph Backend["FastAPI Backend Server (Python 3.10+ - Port 3000)"]
        Router["Cloud-to-Local Router & Fallback Controller"]
        StaticServer["StaticFiles Handler"]
        Prewarm["Model Pre-warmer & Keep-Alive Task"]
    end

    subgraph CloudAI["Cloud AI Infrastructure"]
        GroqLLM["Groq Llama-3.3-70B (Primary Conversational LLM)"]
        GroqEval["Groq Qwen-3.8-27B (FAANG Evaluation JSON)"]
        GroqWhisper["Groq Whisper Large v3 Turbo (STT)"]
        Gemini["Google Gemini 1.5/2.5 Flash (Cloud Backup)"]
    end

    subgraph LocalAI["Local Edge AI (localhost:11434)"]
        Ollama["Ollama Runtime (4-Thread CPU Optimized)"]
        QwenLocal["qwen2.5:1.5b (Fast 3.5s CPU Generation)"]
        LlamaLocal["llama3.2:3b (Deep Reasoning Model)"]
        Adaptive["Local Adaptive NLP Safety Net (0ms Canned Heuristic)"]
    end

    subgraph DB["Supabase Cloud Database & Storage"]
        Auth["Supabase Auth (JWT / Sessions)"]
        Postgres["PostgreSQL 15+ (Profiles, Sessions, Answers, Evaluations)"]
        Storage["Supabase Storage Bucket ('resumes')"]
    end

    Client -->|HTTP / JSON Requests| Backend
    Client -->|Client-Side Supabase SDK| DB
    Backend -->|Groq API SDK| CloudAI
    Backend -->|HTTPX Async Client| LocalAI
    Ollama --> QwenLocal
    Ollama --> LlamaLocal
    Router -->|If Cloud Fails / Offline Switch| LocalAI
    Router -->|If Ollama Times Out| Adaptive
```

---

## 3. Technology Stack by Layer

### 3.1 Frontend Layer

| Technology / Library | Version / Source | Primary Role & Implementation Details |
|---|---|---|
| **HTML5** | W3C Standard | Semantic markup across all application pages (`index.html`, `setup.html`, `interview.html`, `feedback.html`, `dashboard.html`, `login.html`, `register.html`), accessible ARIA attributes, embedded SVG symbols and graphics. |
| **CSS3 & Design System** | Native Vanilla CSS | Glassmorphism (`backdrop-filter: blur()`), CSS Grid, Flexbox, responsive layouts across desktop/tablet/mobile, and custom CSS design tokens (`--accent`, `--bg`, `--surface`, `--gd`). |
| **Theme Engine** | Custom (`theme.js`, `theme.css`) | Instant Light / Dark mode toggle using `html[data-theme="dark"]`, persisted across browser sessions via `localStorage`, synchronized across tabs via storage event listeners. |
| **JavaScript (ES6+)** | Native Vanilla ES6+ | Modern vanilla JavaScript without bulky frameworks: Async/Await, Classes, AbortController timeout management, DOM manipulation, and dynamic state management. |
| **Bootstrap** | `5.3.8` (CDN) | Grid system utilities, modal dialog foundations, and responsive layout primitives. |
| **Bootstrap Icons** | `1.13.1` (CDN) | Vector UI iconography used for controls, action buttons, status pills, and mode tabs. |
| **Google Fonts** | Inter & JetBrains Mono | **Inter** (300-900) for clean interface typography; **JetBrains Mono** for technical code, telemetry metrics, and day-wise roadmap pills. |
| **GSAP & ScrollTrigger** | `3.12.7` (CDN) | High-performance timeline animations on the landing page, interactive animated mascot (`mascot.js`, `auth-mascot.js`), and smooth floating particle meshes. |
| **Canvas Confetti** | `1.9.3` (CDN) | Visual celebratory particles triggered on the feedback page when a candidate achieves a hiring verdict score $\ge 75\%$. |
| **jsPDF** | `2.5.1` (CDN) | Client-side vector PDF generation that compiles and exports the multi-page Executive Candidate Feedback Packet directly in the browser. |

---

### 3.2 Backend Layer (Python & API Gateway)

| Technology / Library | Version / Source | Primary Role & Implementation Details |
|---|---|---|
| **Python** | `3.10+` | Core server language powering the unified API router, background tasks, heuristics, and static file delivery. |
| **FastAPI** | `0.110.0+` | Modern, high-performance asynchronous web framework providing typed request/response validation, dependency injection, and OpenAPI interactive documentation. |
| **Uvicorn** | `0.28.0+` | Production ASGI web server running on `0.0.0.0:3000` with hot-reloading support (`--reload`). |
| **Pydantic** | `v2.x` | Strict data validation models (`ChatRequest`, `EvaluateRequest`, `TurnHistory`, `AnswerItem`) ensuring sanitized data transfer between frontend and backend. |
| **HTTPX** | `0.27.0+` | Next-generation asynchronous HTTP client with connection pooling, custom timeouts, and structured error handling for calls to Ollama and Gemini. |
| **python-dotenv** | `1.0.0+` | Loads secure credentials and operational switches from the local `.env` file into runtime environment variables. |
| **Asyncio** | Built-in | Manages concurrent non-blocking tasks, asynchronous background model pre-warming, and timeout cancellation guards. |

---

### 3.3 Artificial Intelligence & Large Language Models (LLMs)

MockMate employs a **4-tier prioritized fallback pipeline**:

```
Tier 1: Groq Cloud (Ultra-Fast) 
   │ (on timeout > 4s or rate limit)
   ▼
Tier 2: Google Gemini Flash (Cloud Backup) 
   │ (on network failure / offline switch)
   ▼
Tier 3: Local Ollama (Local CPU/GPU Inference) 
   │ (on CPU timeout > 15s)
   ▼
Tier 4: Local Adaptive Safety Net (0ms Rule-Based Engine)
```

| Engine / Provider | Model Used | Latency | Primary Function |
|---|---|---|---|
| **Groq Cloud API** | `llama-3.3-70b-versatile` | ~400ms | Real-time conversational interview brain. Evaluates answers and generates concise (<40 words) follow-up questions. |
| **Groq Cloud API** | `qwen/qwen3.8-27b` | ~2.5s | FAANG Principal Hiring Committee evaluation engine. Produces comprehensive JSON reports with 6-axis radar scores and 7-day action plans. |
| **Groq Cloud API** | `whisper-large-v3-turbo` | ~300ms | Fast cloud speech-to-text audio transcription. |
| **Google Gemini API** | `gemini-1.5-flash` / `gemini-2.5-flash` | ~1.2s | Secondary cloud fallback providing multi-modal reasoning and backup question generation. |
| **Local Ollama** | `qwen2.5:1.5b` | **~3.5s** | High-speed local CPU inference model (986 MB). Pre-warmed with `keep_alive: "60m"` and optimized with 4 CPU threads. |
| **Local Ollama** | `llama3.2:3b` | ~18s | High-capacity offline reasoning model (2.6 GB uncompressed) for complex technical assessments. |
| **Local Adaptive Safety Net** | Rule-Based Heuristic | **0ms** | Zero-dependency heuristic pattern-matcher (`call_local_adaptive`) ensuring that MockMate never crashes during a viva or offline presentation. |

---

### 3.4 Speech, Audio & Multi-Modal Input

| Capability | Technology / Standard | Implementation Details |
|---|---|---|
| **Live Speech-to-Text (STT)** | **Web Speech API** (`SpeechRecognition` / `webkitSpeechRecognition`) | Native browser continuous speech recognition capturing voice input without sending voice data over external networks. |
| **Cloud Speech Transcription** | **Groq Whisper API** (`whisper-large-v3-turbo`) | High-accuracy neural speech-to-text fallback for audio recordings. |
| **Live Audio Waveform Visualizer** | **Web Audio API** (`AudioContext`, `AnalyserNode`, HTML5 Canvas) | Computes real-time frequency data from the candidate's microphone input to render animated emerald sound waves. |
| **Text-to-Speech (TTS)** | **Web Speech Synthesis API** (`SpeechSynthesis`, `SpeechSynthesisUtterance`) | In-browser voice synthesis with customizable speech rate, pitch, and voice selection for AI interviewer speech playback. |
| **Interactive Sound Effects** | **HTML5 Audio** (`Audio()`) | Interactive sound design for UI buttons and mascot interactions (`mascot-hello.mp3`). |

---

### 3.5 Database, Authentication & Cloud Storage (Supabase)

| Layer | Technology | Details & Schema Reference |
|---|---|---|
| **Database Engine** | **PostgreSQL 15+** | Relational cloud database hosted on Supabase with cascading foreign keys, triggers, and automated timestamps. |
| **Client SDK** | `@supabase/supabase-js v2` | Browser-native client used for authentication and database CRUD operations. |
| **Authentication** | **Supabase Auth** | Email/Password user registration, login, JWT session management, and local storage token caching. |
| **User Profiles** | `public.profiles` | User UUID, full name, email, subscription plan (`standard`/`premium`), target role, seniority level, and avatar. |
| **Interview Sessions** | `public.interview_sessions` | Session ID, target role, level, format, persona, duration, focus tags, job description, and scratchpad notes. |
| **Q&A History** | `public.session_answers` | Individual questions, candidate answers, input mode, 0-100 score, STAR methodology audit (`{s, t, a, r}`), and Staff Engineer model answers. |
| **Evaluation Reports** | `public.session_evaluations` | Hiring committee verdict (`STRONG HIRE`, `HIRE`, `LEAN HIRE`, `NEEDS PRACTICE`), 6-axis radar metrics, and 7-day sprint action plans. |
| **Row Level Security (RLS)** | PostgreSQL RLS Policies | Dual-mode security: strict isolation for authenticated users (`auth.uid() = user_id`) and open access for anonymous/guest practice sessions. |
| **Cloud Object Storage** | **Supabase Storage** | Private `'resumes'` bucket configured for secure PDF resume uploads. |

---

### 3.6 DevOps, Tooling & Startup Scripts

| Tool / Script | Environment | Purpose |
|---|---|---|
| **`Start-MockMate.bat`** | Windows Command Line | One-click startup script: navigates to workspace directory, launches FastAPI backend via `python server.py`, and automatically opens the browser at `http://localhost:3000`. |
| **`Open-MockMate-Login.bat`** | Windows Command Line | Quick launcher that directly opens the authentication screen in the default browser. |
| **`.env`** | Environment Config | Secure configuration file managing API keys (`GROQ_API_KEY`, `GEMINI_API_KEY`), offline toggles (`OFFLINE_MODE`), and local models (`OLLAMA_MODEL`). |
| **`env.js`** | Client Config | Client-side fallback configuration exposing API keys and Supabase connection strings to browser scripts when served statically. |
| **PowerShell & Batch** | Windows OS | Automation of server processes, Ollama model pulling, and background execution management. |

---

## 4. File-to-Technology Mapping

| File Path | Primary Technology | Description / Responsibilities |
|---|---|---|
| [`server.py`](file:///c:/MockMate/server.py) | Python, FastAPI, Uvicorn, HTTPX | Unified backend server, static file host, API endpoints, Cloud-to-Local Fallback Router, and Ollama pre-warming. |
| [`requirements.txt`](file:///c:/MockMate/requirements.txt) | Python Pip Packages | Core backend dependencies (`fastapi`, `uvicorn`, `python-dotenv`, `groq`, `httpx`). |
| [`interview.html`](file:///c:/MockMate/interview.html) / [`interview.js`](file:///c:/MockMate/interview.js) | HTML5, ES6+, Web Audio API, Web Speech API | Live interview room, typing animation, live mic visualizer, message action bar (Copy/Edit Prompt), and question audio. |
| [`feedback.html`](file:///c:/MockMate/feedback.html) / [`feedback.js`](file:///c:/MockMate/feedback.html) | HTML5, ES6+, jsPDF, Canvas Confetti | Executive report card, STAR methodology audit, 6-axis matrix, 7-day action sprint, and vector PDF export. |
| [`setup.html`](file:///c:/MockMate/setup.html) / [`setup.js`](file:///c:/MockMate/setup.js) | HTML5, ES6+, Bootstrap | Guided setup wizard configuring role, seniority, persona, focus areas, target JD, and resume upload. |
| [`dashboard.html`](file:///c:/MockMate/dashboard.html) / [`dashboard.js`](file:///c:/MockMate/dashboard.js) | HTML5, ES6+, Supabase Client | Candidate progress dashboard tracking past sessions, cumulative scores, and historical feedback. |
| [`login.html`](file:///c:/MockMate/login.html) / [`register.html`](file:///c:/MockMate/register.html) / [`auth.js`](file:///c:/MockMate/auth.js) | HTML5, CSS3, Supabase Auth | User authentication portal with client validation, animated mascot, and profile initialization. |
| [`theme.js`](file:///c:/MockMate/theme.js) / [`theme.css`](file:///c:/MockMate/theme.css) | Vanilla JS, CSS Variables | Global dark/light theme switcher with persistent local storage and high-contrast color tokens. |
| [`supabase-client.js`](file:///c:/MockMate/supabase-client.js) | Supabase JS Client v2 | Centralized Supabase client initialization, connection verification, and session persistence helpers. |
| [`mascot.js`](file:///c:/MockMate/mascot.js) / [`auth-mascot.js`](file:///c:/MockMate/auth-mascot.js) | Vanilla JS, GSAP, Audio API | Interactive animated Mascot character with voice intro and interactive physics. |

---

## 5. Architectural Highlights & Engineering Decisions

1. **Why FastAPI over traditional Flask or Express?**  
   FastAPI provides native asynchronous event loops (`async`/`await`), built-in Pydantic data validation, and asynchronous HTTP client integration (`httpx`), allowing concurrent execution of LLM streams and background pre-warming tasks with zero blocking latency.
2. **Why Cloud-to-Local Hybrid with Ollama?**  
   Pure cloud architectures fail when Wi-Fi is unreliable, and pure local architectures require expensive high-end GPUs. By combining **Groq (400ms cloud)** with **Ollama Qwen 2.5 1.5B (3.5s local CPU)**, MockMate gives the user instant sub-second responses when connected and reliable zero-command fallback when offline.
3. **Why Vanilla JS over React/Angular?**  
   Zero build step (`npm run build`), instant hot-reload, zero bundle bloat, direct access to browser Web APIs (AudioContext, SpeechRecognition, Canvas), and frictionless hosting directly from FastAPI static mounts.
4. **Why Supabase + PostgreSQL?**  
   Provides production-ready relational data structures (foreign keys, cascading deletes, JSONB fields) and instant authentication with Row Level Security (RLS) while supporting anonymous guest users without friction.
