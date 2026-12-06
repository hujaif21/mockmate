<div align="center">

# MockMate AI

**Intelligent Realistic Technical, Behavioral & System Design Mock Interview Platform**

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/HTML)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](https://developer.mozilla.org/en-US/docs/Web/CSS)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![Python](https://img.shields.io/badge/Python-3.x-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Google Gemini](https://img.shields.io/badge/Google%20Gemini-AI-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)

</div>

---

## Overview

**MockMate AI** is a browser-native mock interview platform for technical, behavioral, and system design practice. Its **`MockMateAIEngine`** evaluates answers against the STAR framework, keeps spoken responses concise (`< 50` words), adapts follow-up questions in real time, and falls back smoothly to a local NLP engine when offline or unconfigured.

### Core Highlights

- **Adaptive AI Interviewer:** One-question-at-a-time flow with entity extraction, STAR evaluation, and automatic local NLP fallback.
- **Multi-Modal Candidate Input:**
  - **Text Mode:** Structured editor with real-time STAR chips (`Situation`, `Task`, `Action`, `Result`).
  - **Voice Mode:** Live microphone waveform visualizer (Web Audio API), Speech-To-Text input, and Text-To-Speech playback (Gemini TTS Edge Function + browser `SpeechSynthesis` fallback).
  - **Code Mode:** Split-screen **CodeMirror 5** editor for JavaScript, TypeScript, Python, Java, and C++ with client-side test execution and console output.
- **Setup Wizard (`setup.html`):** Choose target role, seniority (`Junior` to `Staff`), format (`Technical`, `Behavioral`, `System Design`), persona, focus topics, job description, and private resume PDF upload.
- **Executive Evaluation & PDF (`feedback.html`):** Scores sessions across **5 rubrics** (*Communication, Structure, Technical, Confidence, Clarity*), adds question-level feedback, and exports a multi-page **jsPDF** report.
- **Progress Dashboard (`dashboard.html`):** Tracks historical readiness scores, weak skill tags, and one-click retry sessions (`retry_of`).

---

## Architecture & Flow

```text
[ Candidate ]
     │
     ▼
[ register.html / login.html ] ──(Supabase Auth)──► public.profiles
     │
     ▼
[ index.html ] (Landing Page, Interactive Mascot & Theme Switcher)
     │
     ▼
[ setup.html ] ──► Role, Seniority, Format, Persona, Focus Areas, Resume PDF
     │            └─► public.interview_sessions
     ▼
[ interview.html ] ◄──► MockMateAIEngine (Gemini API / Local NLP Fallback)
     │                 ├─► Web Audio Waveform + Live STT / Gemini TTS
     │                 ├─► CodeMirror 5 IDE + Test Runner
     │                 └─► public.session_answers
     ▼
[ feedback.html ] ──► 5-Rubric Evaluation + Actionable Coaching
     │               ├─► public.session_evaluations
     │               └─► Multi-Page Executive PDF Export (jsPDF)
     ▼
[ dashboard.html ] ──► Session History, Weak Area Tracking & Retry Launcher
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | HTML5, CSS3 (Glassmorphism, CSS Grid/Flexbox, Light/Dark Tokens), Vanilla ES6+ JavaScript |
| **AI & Voice** | Google Gemini API (`gemini-1.5-flash`), Supabase Edge Functions (`gemini-tts`), Web Audio API, Web Speech API |
| **IDE & PDF** | CodeMirror `5.65.16`, jsPDF `2.5.1` |
| **UI & Motion** | GSAP `3.12.7` + ScrollTrigger, Bootstrap `5.3.8`, Bootstrap Icons `1.13.1` |
| **Database & Auth** | Supabase PostgreSQL 15+, Auth, Row Level Security (RLS), Private `resumes` Storage Bucket |
| **Local Server** | Python 3 (`http.server` / FastAPI server) |

---

## Database Schema (Supabase)

All tables use **Row Level Security (RLS)** scoped by `auth.uid()`:

| Resource | Purpose |
|---|---|
| `public.profiles` | Extends `auth.users` (`id`, `name`, `email`, `plan`, timestamps) |
| `public.interview_sessions` | Session config (`role`, `level`, `type`, `persona`, `focus_areas`, `job_description`, `resume_url`, `duration_sec`, `notes`, `retry_of`) |
| `public.session_answers` | Per-turn questions (`q`), answers (`a`), `question_index`, and `mode` (`'text'`, `'voice'`, `'code'`) |
| `public.session_evaluations` | `0–100` scores (`overall`, `communication`, `structure`, `technical`, `confidence`, `clarity`), `actions` (`jsonb`), and `summary` |
| `resumes` (Bucket) | Private storage (`10 MB` max, `application/pdf`) isolated per `auth.uid()` folder |

---

## Runtime & Client Config

<details>
<summary><code>env.js</code> — Gemini Key Loader & <code>localStorage</code> Sync</summary>

```javascript
/* ══════════════════════════════════════════════════════════════
   MockMate AI — Environment & API Configuration
   Automatically loaded into browser memory
   ══════════════════════════════════════════════════════════════ */
window.MOCKMATE_GEMINI_KEY = "";

// Automatically persist to localStorage so any page can access it immediately
try {
    if (window.MOCKMATE_GEMINI_KEY && window.MOCKMATE_GEMINI_KEY.trim()) {
        localStorage.setItem('mm_gemini_api_key', window.MOCKMATE_GEMINI_KEY.trim());
    }
} catch (_) {}
```

</details>

<details>
<summary><code>supabase-client.js</code> — Supabase Connection Config</summary>

```javascript
// ─────────────────────────────────────────────────────────────
// Supabase publishable keys (sb_publishable_) and legacy anon JWT keys are supported.
// ─────────────────────────────────────────────────────────────
const SUPABASE_URL = '';
const SUPABASE_ANON_KEY = window.MOCKMATE_SUPABASE_ANON_KEY
    || '';

const CONFIG = {
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY
};
```

</details>

> Keep live API keys and secrets out of committed code—place secrets in `.env` (ignored via `.gitignore`) or inject them at runtime.

---

## Quick Start

### 1. Clone & Enter Repository
```bash
git clone [https://github.com/hujaif21/mockmate.git](https://github.com/hujaif21/mockmate.git)
cd mockmate
```

### 2. Add Environment Keys
Create a local `.env` file (excluded by `.gitignore`) and configure your values in `.env`, `env.js`, and `supabase-client.js`:
```env
GEMINI_API_KEY=your_google_gemini_api_key
SUPABASE_URL=your_supabase_project_url
SUPABASE_ANON_KEY=your_supabase_anon_key
```

### 3. Launch the App
- **Windows:** Run `Start-MockMate.bat` to launch on port `3000` and open `http://localhost:3000/index.html`.
- **Terminal:**
  ```bash
  pip install -r requirements.txt
  python server.py
  ```
  Open `http://localhost:3000/index.html` in your browser.

---

## Author

**Hujaif Belim**  
[Portfolio](https://hujaif-portfolio.vercel.app) · [GitHub](https://github.com/hujaif21)
