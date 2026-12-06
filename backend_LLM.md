Analyzed backend_LLM.md:L1-33

This is a **brilliant, production-grade architecture**. In a viva, hackathon, or college demo, relying 100% on cloud APIs over unpredictable campus Wi-Fi is the #1 reason AI projects stall. A **Cloud-to-Local Fallback Router** with an explicit **Emergency Offline Switch** makes MockMate virtually indestructible.

Before we write a single line of code, let's break down the system architecture and examine exactly how this pipeline will operate across our **three core modes: Text, Voice, and the Code Arena**.

---

### 1. Architectural Foundation: Where Does This Router Live?

Currently, MockMate runs via:
1. `Start-MockMate.bat` launching Python's static server: `python -m http.server 3000`.
2. Browser JavaScript making direct calls to Gemini and Supabase.

To make your plan work:
- Browser JavaScript **cannot** run Python libraries like `faster-whisper`, `kokoro-onnx`, or `piper-tts` directly on the CPU.
- Therefore, we replace `python -m http.server` with a lightweight **Python Backend Server** (e.g., **FastAPI** or **Flask** in a `server.py`).
- This server will:
  1. Continue serving all frontend files (`index.html`, `interview.html`, styles, etc.) on `http://localhost:3000`.
  2. Expose 3 clean API endpoints:
     - `POST /api/transcribe` (Step 1: Audio $\rightarrow$ Text)
     - `POST /api/chat` (Step 2: LLM Brain $\rightarrow$ Feedback & Next Question)
     - `POST /api/tts` (Step 3: Text $\rightarrow$ Audio speech)
  3. Host the **Fallback Router** with timeout guards (2s for Whisper, 3s for LLM) and check the `OFFLINE_MODE` flag.

---

### 2. Deep Dive: How the Plan Executes in Each Mode

Here is how each of our 3 modes will utilize the 3-step pipeline:

```
┌────────────────────────────────────────────────────────────────────────┐
│                          MOCKMATE FRONTEND                             │
│       [ Mode 1: Text ]    [ Mode 2: Voice ]    [ Mode 3: Code Arena ]  │
└───────────────┬───────────────────┬───────────────────┬────────────────┘
                │                   │                   │
                ▼                   ▼                   ▼
        Types Answer        Records Mic Blob    Writes Code + Tests
                │                   │                   │
                │            (POST /transcribe)         │
                │           Groq Whisper ──► Local      │
                │                   │                   │
                └───────────────────┼───────────────────┘
                                    │
                                    ▼
                             (POST /chat)
         Groq Llama-3.3-70B ──► Gemini Flash ──► Local Ollama
                                    │
                                    ▼
                             (POST /tts)
                      Local Kokoro ──► Piper TTS
                                    │
                                    ▼
                       Browser Plays Audio + Next Q
```

---

#### Function A: Text Mode (Traditional / STAR Format)
- **Step 1 (Listening - STT):** **Skipped.**
  - The candidate types directly or uses STAR chips (`Situation`, `Task`, `Action`, `Result`).
- **Step 2 (Thinking - LLM Brain):**
  - **Payload:** User text + Role/Level context + Conversation history.
  - **Router Flow:**
    1. *Attempt 1 (Cloud):* Groq (`llama-3.3-70b-versatile`) — returns in ~400ms.
    2. *Attempt 2 (Cloud Backup):* Gemini (`gemini-1.5-flash` or `gemini-2.5-flash`) — catches rate-limits/Groq downtime.
    3. *Attempt 3 (Local Offline):* Ollama (`qwen2.5:1.5b` or `llama3.2:1b`) running on CPU.
  - **Output Constraints:** Concise conversational transition + 1 focused question (< 50 words, plain English, no markdown formatting).
- **Step 3 (Speaking - TTS):**
  - Triggered when the user clicks the **Listen** button on the AI bubble (or auto-spoken if enabled).
  - Generated locally via **Kokoro ONNX** $\rightarrow$ fallback to **Piper TTS** $\rightarrow$ fallback to Web Speech API.

---

#### Function B: Voice Mode (Real-Time Audio Interview)
- **Step 1 (Listening - STT):** **Critical First Step.**
  - Candidate speaks into their microphone. Frontend captures audio via `MediaRecorder` (`audio/webm` or `wav`).
  - When the candidate clicks *Submit Answer*, the audio blob is sent to `/api/transcribe`:
    1. *Attempt 1 (Cloud):* Groq Whisper (`whisper-large-v3-turbo`) with a **2.0-second timeout**. (Transcribes near-instantaneously: ~300ms).
    2. *Attempt 2 (Local Offline):* `faster-whisper` (`tiny.en` model, 75MB) on laptop CPU.
  - The transcribed text is immediately displayed in the user's chat bubble.
- **Step 2 (Thinking - LLM Brain):**
  - Same routing (Groq $\rightarrow$ Gemini $\rightarrow$ Ollama).
  - Evaluates spoken clarity and extracts concepts, providing a realistic conversational reaction.
- **Step 3 (Speaking - TTS):** **Immediate & Automatic.**
  - The AI interviewer must speak back naturally without awkward delays.
  - Because TTS runs **100% locally** (Kokoro ONNX $\rightarrow$ Piper), there is **zero cloud network round-trip** for audio synthesis. The AI begins speaking back almost instantly.

---

#### Function C: The Special Code Arena (IDE + Multi-Language Runner)
*This is the most critical to design properly, because coding interviews require different reasoning than behavioral interviews.*

- **Step 1 (Listening - STT):**
  - Candidate writes code in CodeMirror (JavaScript, Python, C++, etc.).
  - Can optionally speak or type their approach/notes alongside the code.
- **Step 2 (Thinking - Specialized Code Review Brain):**
  - **Payload Sent to LLM:**
    1. Target Problem statement & chosen language.
    2. Candidate's actual source code.
    3. Test case execution results (e.g., `4/4 passed in 12ms` or `Time Limit Exceeded` or `Failed on edge case []`).
  - **Specialized LLM Instructions (Prompt Engineering):**
    - The AI interviewer does *not* just say "good job". Like a senior tech lead at Google or Meta, it inspects:
      - **Time & Space Complexity:** e.g., *"Your solution passes all test cases in $O(n)$ time. What is the auxiliary space complexity of your hash map?"*
      - **Optimization / Edge Cases:** e.g., *"This works for non-negative integers, but how would your pointer logic behave if the array contains negative numbers or duplicates?"*
      - **Failure Diagnosis (if tests failed):** If the candidate failed tests or timed out, the AI does *not* give away the code solution; it asks a diagnostic probing question: *"I notice test 3 failed with an off-by-one boundary. Walk me through how your while-loop terminates."*
  - **Router Flow:**
    - Groq Llama-3.3-70B has top-tier code intelligence. If offline, Ollama (Qwen2.5-Coder:1.5b or standard Qwen2.5:1.5b) handles the code analysis locally.
- **Step 3 (Speaking - TTS):**
  - The technical follow-up is read aloud via Kokoro/Piper so the interview maintains its live audio feel even during coding rounds!

---

### 3. The "Magic Switch" (Emergency Offline Toggle)

Where should this switch live in the UI?
- In the top navigation bar of `interview.html` (next to the timer and question counter), we can add an **Online / Offline Mode Toggle**:
  - **`Auto (Cloud First)` (Default):** Tries Groq/Gemini with strict 2–3s timeouts $\rightarrow$ falls back to local.
  - **`Force Offline` (The Panic Button):** Bypasses all cloud networks immediately. Zero network requests, zero timeout wait. Every turn completes in ~1 second directly on your laptop CPU.

---

### 4. Hardware & Dependency Verification (Questions for You)

Before we outline the exact implementation steps:
1. **Ollama:** Do you already have Ollama installed on your laptop, or do we need to download/pull `qwen2.5:1.5b` (or `llama3.2:1b`)?
2. **Groq API Key:** Do you already have a free API key from [Groq Console](https://console.groq.com/)? (Groq's free tier gives blazing fast Llama-3.3 and Whisper).
3. **Laptop Specs:** Does your laptop have an NVIDIA GPU, or will the local fallback run purely on CPU? (Both Kokoro ONNX and `faster-whisper` tiny run smoothly on pure CPU, which is great).

How does this breakdown feel to you? Would you like to adjust any part of the flow for Text, Voice, or the Code Arena before we plan the next step?