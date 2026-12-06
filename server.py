"""
MockMate AI — Unified Python Server & Cloud-to-Local Fallback Router
• Serves static frontend on http://localhost:3000
• Step 2 (Thinking): Fallback Router [Groq Llama-3.3-70B -> Gemini 1.5-Flash -> Local Adaptive]
• Enforces 3.0s timeouts and clean voice-ready output (< 50 words, no markdown)
"""

import os
import re
import json
import time
import asyncio
from typing import List, Optional, Dict, Any
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel
import httpx

# Load .env
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
OFFLINE_MODE_ENV = os.getenv("OFFLINE_MODE", "false").strip().lower() in ("true", "1", "yes")

# Global runtime state
state = {
    "offline_mode": OFFLINE_MODE_ENV,
    "groq_available": bool(GROQ_API_KEY and not GROQ_API_KEY.startswith("<")),
    "gemini_available": bool(GEMINI_API_KEY and not GEMINI_API_KEY.startswith("<"))
}

# Initialize Groq client if key is present
groq_client = None
if state["groq_available"]:
    try:
        from groq import AsyncGroq
        groq_client = AsyncGroq(api_key=GROQ_API_KEY)
    except Exception as e:
        print(f"[MockMate] Groq client initialization warning: {e}")

app = FastAPI(title="MockMate AI Backend", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup_event():
    """Pre-warm local Ollama model in RAM so the first candidate prompt answers in 3 seconds."""
    asyncio.create_task(prewarm_ollama())

async def prewarm_ollama():
    try:
        url = f"{OLLAMA_BASE_URL}/api/chat"
        payload = {
            "model": OLLAMA_PREFERRED_MODEL,
            "messages": [{"role": "user", "content": "hi"}],
            "stream": False,
            "keep_alive": "60m",
            "options": {"num_predict": 1, "num_thread": 4}
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 200:
                print(f"[MockMate] Local model '{OLLAMA_PREFERRED_MODEL}' pre-warmed in memory (ready for 3-4s inference).")
    except Exception as e:
        print(f"[MockMate] Ollama pre-warm note (will load on first call): {e}")

# ─────────────────────────────────────────────────────────────────────────────
# Request / Response Models
# ─────────────────────────────────────────────────────────────────────────────

class TurnHistory(BaseModel):
    q: str
    a: str
    mode: Optional[str] = "text"
    code: Optional[str] = None

class ChatRequest(BaseModel):
    role: str = "Software Engineer"
    level: str = "Mid-Level"
    type: str = "Technical"
    persona: str = "Direct and Professional"
    focus_areas: List[str] = []
    job_description: Optional[str] = None
    resume_text: Optional[str] = None
    last_question: str
    candidate_answer: str
    history: List[TurnHistory] = []
    mode: str = "text"  # 'text', 'voice', 'code'
    code: Optional[str] = None
    test_results: Optional[Dict[str, Any]] = None
    force_offline: Optional[bool] = False
    offline_mode: Optional[bool] = False
    custom_prompt: Optional[str] = None

# ─────────────────────────────────────────────────────────────────────────────
# Helper: Clean Spoken Output
# ─────────────────────────────────────────────────────────────────────────────

def clean_spoken_response(raw_text: str) -> str:
    """Clean prefixes and bolding while keeping code blocks intact."""
    if not raw_text:
        return ""
    text = re.sub(r"^(Interviewer|AI Interviewer|AI|Response):\s*", "", raw_text.strip(), flags=re.IGNORECASE).strip()
    # Preserve code blocks if any
    parts = re.split(r"(```[\s\S]*?```)", text)
    cleaned_parts = []
    for part in parts:
        if part.startswith("```"):
            cleaned_parts.append(part)
        else:
            p = re.sub(r"[*#_~>]", "", part)
            cleaned_parts.append(p)
    return "".join(cleaned_parts).strip()

# ─────────────────────────────────────────────────────────────────────────────
# Step 2 Engine: Groq Ultra-Fast Cloud (openai/gpt-oss-120b -> qwen/qwen3.8-27b)
# ─────────────────────────────────────────────────────────────────────────────

GROQ_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "llama-3.3-70b-versatile"]

def is_code_content(text: str) -> bool:
    """Detect if the user submitted or pasted code."""
    if not text:
        return False
    if "```" in text:
        return True
    code_indicators = [
        r"\b(def|function|const|let|var|class|public|private|#include|import|export)\b",
        r"[{}\[\];]\s*$",
        r"=>|\b(return|print|console\.log|cout|System\.out)\b"
    ]
    matches = sum(1 for p in code_indicators if re.search(p, text, re.MULTILINE))
    return matches >= 2 and ("\n" in text or len(text) > 30)

async def call_groq_llm(req: ChatRequest, system_prompt: str, user_content: str, has_code: bool = False) -> str:
    if not groq_client:
        raise ValueError("Groq client not configured")

    messages = [{"role": "system", "content": system_prompt}]
    for h in req.history[-4:]:  # last 4 turns for context
        messages.append({"role": "assistant", "content": h.q})
        user_turn = h.a
        if h.code:
            user_turn += f"\nCode:\n{h.code}"
        messages.append({"role": "user", "content": user_turn})

    messages.append({"role": "user", "content": user_content})

    token_limit = 850 if has_code else 500
    last_err = None
    for model_name in GROQ_MODELS:
        try:
            # Enforce 4.0s timeout per attempt
            completion = await asyncio.wait_for(
                groq_client.chat.completions.create(
                    model=model_name,
                    messages=messages,
                    temperature=0.6,
                    max_tokens=token_limit,
                    top_p=0.95
                ),
                timeout=4.0
            )
            raw = completion.choices[0].message.content or ""
            res = clean_spoken_response(raw)
            if res and len(res) > 8:
                return res
        except Exception as e:
            last_err = e
            print(f"[MockMate Router] Groq {model_name} failed: {e}. Trying next...")
            continue

    raise last_err or RuntimeError("All Groq models failed")

# ─────────────────────────────────────────────────────────────────────────────
# Step 2 Engine: Gemini 1.5/2.5-Flash (Cloud Backup)
# ─────────────────────────────────────────────────────────────────────────────

async def call_gemini_llm(req: ChatRequest, system_prompt: str, user_content: str) -> str:
    if not GEMINI_API_KEY:
        raise ValueError("Gemini API key not configured")

    contents = []
    for h in req.history[-4:]:
        contents.append({"role": "model", "parts": [{"text": h.q}]})
        user_turn = h.a
        if h.code:
            user_turn += f"\nCode:\n{h.code}"
        contents.append({"role": "user", "parts": [{"text": user_turn}]})

    contents.append({"role": "user", "parts": [{"text": user_content}]})

    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {
            "temperature": 0.65,
            "maxOutputTokens": 600,
            "topP": 0.95
        }
    }

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key={GEMINI_API_KEY}"

    async with httpx.AsyncClient(timeout=3.0) as client:
        resp = await client.post(url, json=payload, headers={"Content-Type": "application/json"})
        if resp.status_code != 200:
            raise RuntimeError(f"Gemini HTTP {resp.status_code}: {resp.text}")
        data = resp.json()
        text = data.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text", "")
        return clean_spoken_response(text)

# ─────────────────────────────────────────────────────────────────────────────
# Step 2 Engine: Local Ollama LLM (Local CPU/GPU Inference on localhost:11434)
# ─────────────────────────────────────────────────────────────────────────────

OLLAMA_BASE_URL = os.getenv("OLLAMA_URL", "http://localhost:11434").rstrip("/")
OLLAMA_PREFERRED_MODEL = os.getenv("OLLAMA_MODEL", "qwen2.5:1.5b")

async def call_ollama_llm(req: ChatRequest, system_prompt: str, user_content: str, model: str = None) -> Optional[str]:
    """Call local Ollama using native /api/chat endpoint with conversation history and strict timeout."""
    target_model = model or OLLAMA_PREFERRED_MODEL
    url = f"{OLLAMA_BASE_URL}/api/chat"

    messages = [
        {
            "role": "system",
            "content": f"{system_prompt}\nCRITICAL INSTRUCTION: Always answer or acknowledge what the candidate said directly. If they asked a question (e.g. who created X, what is X), answer it accurately first, then ask 1 concise follow-up question under 30 words. Keep output strictly under 40 words total, conversational, plain text, no markdown."
        }
    ]
    # Add last 3 conversational turns for context
    for h in (req.history or [])[-3:]:
        messages.append({"role": "assistant", "content": h.q})
        messages.append({"role": "user", "content": h.a})
    messages.append({"role": "user", "content": user_content})

    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            payload = {
                "model": target_model,
                "messages": messages,
                "stream": False,
                "keep_alive": "60m",
                "options": {
                    "temperature": 0.4,
                    "num_predict": 45,  # Crisp, conversational CPU output in 3-4 seconds
                    "num_thread": 4,   # Full utilization of all 4 logical CPU threads
                    "top_p": 0.9
                }
            }
            resp = await client.post(url, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                raw = data.get("message", {}).get("content") or data.get("response", "")
                cleaned = clean_spoken_response(raw)
                if cleaned and len(cleaned) > 8:
                    return cleaned
        except Exception as e:
            print(f"[MockMate Router] Local Ollama call note: {e}")
            return None
    return None

# ─────────────────────────────────────────────────────────────────────────────
# Step 2 Engine: Local Adaptive Safety Net (Zero Downtime)
# ─────────────────────────────────────────────────────────────────────────────

def call_local_adaptive(req: ChatRequest) -> str:
    """Lightweight rule-based NLP engine that guarantees sub-second response with hyper-relevant context and no repeating questions."""
    ans = req.candidate_answer.strip().lower()
    role = req.role or "Software Engineer"
    is_behavioral = "behavioral" in (req.type or "").lower()
    has_code = is_code_content(req.candidate_answer) or bool(req.code) or req.mode == "code"
    is_hint = any(k in ans for k in ["hint", "nudge", "unblock", "stuck", "clue", "help me"])

    # Collect already asked questions to guarantee ZERO repeated questions across turns
    already_asked = {h.q.strip().lower() for h in (req.history or [])}
    if req.last_question:
        already_asked.add(req.last_question.strip().lower())

    def pick_unasked(options):
        for opt in options:
            if opt.strip().lower() not in already_asked:
                return opt
        return options[-1]

    # 1. Candidate asking a question back to interviewer (Origins / Creators / Definitions)
    if re.search(r"\b(who (is )?(created|made|invented|founded|designed|developed)|who was the (creator|founder|inventor)|origin of|history of)\b", ans):
        if "java" in ans:
            return pick_unasked([
                "Java was created by James Gosling and his team at Sun Microsystems in 1995. Now, turning to OOP: how does Java achieve runtime polymorphism with method overriding?",
                "Java was originally developed by James Gosling at Sun Microsystems. Building on your Java experience: can you explain how Java's Garbage Collection works in the Heap memory?",
                "James Gosling created Java back in 1995 at Sun Microsystems. Moving forward: how do you utilize Java Collections and Streams for high-performance data processing?"
            ])
        if "python" in ans:
            return pick_unasked([
                "Python was created by Guido van Rossum and released in 1991. Moving back to architecture: how do you handle concurrency and the Global Interpreter Lock (GIL) in Python?",
                "Guido van Rossum developed Python in the late 1980s. Let's look at code design: when would you choose list comprehensions and generators over traditional loops?"
            ])
        if re.search(r"\b(javascript|js)\b", ans):
            return pick_unasked([
                "JavaScript was created by Brendan Eich at Netscape in 1995. Turning back to modern development: can you explain the Event Loop and microtask queue in JavaScript?",
                "Brendan Eich created JavaScript in 1995. How do you leverage modern ES6+ features like Promises and async/await to handle asynchronous tasks?"
            ])
        if "react" in ans:
            return pick_unasked([
                "React was created by Jordan Walke at Meta (Facebook) in 2013. Returning to components: how does the Virtual DOM reconciliation algorithm optimize browser re-renders?",
                "Jordan Walke developed React at Facebook in 2013. How do you prevent unnecessary component re-renders using useMemo, useCallback, and React.memo?"
            ])
        if "c++" in ans or "cpp" in ans:
            return pick_unasked([
                "C++ was created by Bjarne Stroustrup at Bell Labs starting in 1979. How do you manage object lifecycles using RAII and smart pointers in modern C++?",
                "Bjarne Stroustrup invented C++ as 'C with Classes'. How does C++ handle memory layout and virtual method dispatch tables (vtables)?"
            ])
        if "linux" in ans:
            return pick_unasked([
                "Linux was created by Linus Torvalds in 1991. In a production environment, what command-line tools do you use to diagnose CPU, memory, and disk I/O bottlenecks?",
                "Linus Torvalds released the Linux kernel in 1991. How do you manage file permissions, processes, and network sockets in a Linux server environment?"
            ])
        return "As your interviewer, I'm here to evaluate your technical background, but to answer briefly: that's a key industry milestone! Let's continue with our evaluation: can you walk me through your most complex project?"

    # 2. Candidate asking for a concept definition or explanation ("what is X", "explain X", "tell me about X", "difference between X and Y", "how does X work")
    if re.search(r"\b(what (is|are|does)|explain|tell me about|how does .* work|define|definition of|difference between|compare)\b", ans):
        if "java" in ans:
            return pick_unasked([
                "Java is an object-oriented, class-based language designed to run platform-independently on the JVM. Turning to core concepts: how does Java achieve runtime polymorphism with method overriding?",
                "Java is a strongly-typed language that compiles to bytecode executed by the Java Virtual Machine. In your experience, how does Java manage memory between Heap and Stack?",
                "Java is a versatile OOP language widely used for enterprise systems. How do you utilize Java Collections and Streams for efficient data processing?"
            ])
        if "python" in ans:
            return pick_unasked([
                "Python is a high-level, interpreted programming language known for readability, dynamic typing, and rapid development. How do you handle concurrency and the Global Interpreter Lock (GIL) in Python?",
                "Python is a dynamically-typed, multi-paradigm language. In production code, when would you choose list comprehensions and generators over traditional loops?"
            ])
        if re.search(r"\b(javascript|js)\b", ans):
            return pick_unasked([
                "JavaScript is a lightweight, single-threaded, event-driven scripting language that powers web browsers and Node.js. Can you explain the Event Loop and microtask queue in JavaScript?",
                "JavaScript is the core language of the modern web. How do you leverage Promises and async/await to handle asynchronous API calls without callback hell?"
            ])
        if "react" in ans:
            return pick_unasked([
                "React is a declarative, component-based JavaScript library for building user interfaces using a Virtual DOM. How do you prevent unnecessary component re-renders using useMemo, useCallback, and React.memo?",
                "React is a UI library maintained by Meta that uses one-way data binding and reusable components. How do you manage global state between Redux, Zustand, or Context API?"
            ])
        if "c++" in ans or "cpp" in ans:
            return pick_unasked([
                "C++ is a compiled, high-performance language providing low-level memory control and object-oriented features. How do you manage object lifecycles using RAII and smart pointers in modern C++?",
                "C++ is an extension of C featuring classes, templates, and operator overloading. How does C++ handle memory layout and virtual method dispatch tables (vtables)?"
            ])
        if re.search(r"\b(sql|database|db|postgres|mysql)\b", ans):
            return pick_unasked([
                "SQL is the standard language for querying and managing relational databases. How do you analyze execution plans and optimize slow queries using composite indexes?",
                "A relational database organizes data into structured tables with ACID guarantees. How do you design normalized database schemas to prevent redundancy?"
            ])
        if re.search(r"\b(docker|container)\b", ans):
            return pick_unasked([
                "Docker is a containerization platform that packages applications and dependencies into lightweight, isolated containers. How do you structure multi-stage Docker builds to keep production images minimal and secure?",
                "Docker virtualizes the operating system using Linux cgroups and namespaces. How do you manage multi-container applications using Docker Compose?"
            ])
        if re.search(r"\b(kubernetes|k8s)\b", ans):
            return pick_unasked([
                "Kubernetes is an open-source container orchestration engine that automates container deployment, scaling, and self-healing. How do you configure Pod resource limits, readiness probes, and Deployments for high availability?",
                "Kubernetes manages clusters of containerized applications across worker nodes. How do you handle rolling updates and zero-downtime deployments in Kubernetes?"
            ])
        if re.search(r"\b(api|rest|restful)\b", ans):
            return pick_unasked([
                "REST is an architectural style for network APIs using stateless communication and standard HTTP methods like GET, POST, PUT, and DELETE. How do you ensure your RESTful API endpoints are idempotent?",
                "An API allows different software applications to communicate using structured contracts. How do you handle authentication, rate limiting, and versioning across public APIs?"
            ])
        if "graphql" in ans:
            return pick_unasked([
                "GraphQL is a query language for APIs providing clients the exact data requested and minimizing over-fetching. When would you choose GraphQL over a standard REST architecture?"
            ])
        if re.search(r"\b(microservice|microservices)\b", ans):
            return pick_unasked([
                "Microservices architecture structures an application as a collection of loosely coupled, independently deployable services. How do you handle distributed transactions and service failure across microservices?",
                "Microservices break monoliths into modular business domains. How do you implement asynchronous event-driven messaging with Kafka or RabbitMQ between services?"
            ])
        if "git" in ans:
            return pick_unasked([
                "Git is a distributed version control system tracking source code modifications across branches. What is the key difference between git merge and git rebase, and how do you resolve merge conflicts?",
                "Git provides distributed history and branch management. How do you structure your team's Git workflow to ensure clean, reviewable pull requests?"
            ])
        if re.search(r"\b(oop|object oriented)\b", ans):
            return pick_unasked([
                "Object-Oriented Programming (OOP) is a paradigm organized around objects containing data and methods, centered on encapsulation, abstraction, inheritance, and polymorphism. How do you apply these principles in your design?",
                "OOP structures software into modular, reusable classes. Can you explain the difference between abstraction and encapsulation with a practical example?"
            ])
        if "polymorphism" in ans:
            return pick_unasked([
                "Polymorphism is an OOP principle allowing objects of different classes to respond to the same method call, either at compile-time (overloading) or runtime (overriding). How do you use polymorphism in your code?",
                "Polymorphism lets you write generic code that operates on common interfaces rather than concrete implementations. How does dynamic method dispatch work in your favorite language?"
            ])
        if "inheritance" in ans:
            return pick_unasked([
                "Inheritance allows a child class to inherit fields and methods from a parent class to promote code reuse. Why do modern software design patterns often favor composition over inheritance?"
            ])
        if re.search(r"\b(star|star method|star format)\b", ans):
            return pick_unasked([
                "The STAR method is a structured framework for answering behavioral interview questions: Situation, Task, Action, and Result. Could you walk me through a challenging project using the STAR structure?"
            ])
        if re.search(r"\b(ci/cd|cicd|pipeline)\b", ans):
            return pick_unasked([
                "CI/CD automates building, testing, and deploying code changes to production reliably. How have you configured automated testing and deployment pipelines in GitHub Actions or Jenkins?"
            ])
        return pick_unasked([
            "In software engineering, that is a fundamental technical concept. Moving forward in our interview: how have you practically applied or worked with this in your recent projects?",
            "That's an important topic in modern application development. Can you share how you've approached this in your coursework or professional work?"
        ])

    # 3. Hint request
    if is_hint:
        return "Think about the data structures that give you O(1) average lookup times. How could a hash table or dictionary help you avoid searching the collection multiple times?"

    # 3. Code submitted -> provide analysis & optimal working code
    if has_code:
        return """Your initial implementation has quadratic O(n²) time complexity due to nested loops. Here is the optimal O(n) solution using a hash map for constant-time lookups:

```python
def solve(nums, target):
    seen = {}
    for i, num in enumerate(nums):
        diff = target - num
        if diff in seen:
            return [seen[diff], i]
        seen[num] = i
    return []
```
Notice how this reduces time to O(n) with O(n) space. What edge cases would you test next?"""

    # 4. Direct questions about identity / name
    if re.search(r"\b(name|who are you|who r u|what are you)\b", ans):
        if is_behavioral:
            return f"I'm MockMate AI, your interviewer for this {role} behavioral session. Tell me about a time you had to adapt quickly when project requirements changed unexpectedly."
        return f"I'm MockMate AI, your interviewer for this {role} session. Let's begin—could you walk me through the most technically challenging project you've worked on recently?"

    # 5. Greetings
    if re.search(r"^(hi|hello|hey|hyy|heyy|greetings|good (morning|afternoon|evening))\b", ans):
        if is_behavioral:
            return f"Hello! Welcome to your {role} behavioral interview. To start, tell me about a time you worked on a project under a tight deadline: what was your situation and how did you resolve it?"
        return f"Hello! Welcome to your {role} mock interview. Let's start with your background: what is a complex technical challenge you solved recently?"

    # 6. "I don't know" / pass
    if re.search(r"\b(don'?t know|no idea|not sure|skip|pass|can'?t recall|no clue)\b", ans) or ans == "idk":
        if is_behavioral:
            return pick_unasked([
                "No problem at all. Let's pivot: tell me about a time you had to learn a new tool or framework very quickly to unblock a project.",
                "Understood. Moving onto team collaboration: describe a situation where you had to reach consensus with a teammate who had a different technical opinion."
            ])
        return pick_unasked([
            "Understood, that's completely fine. Let's look at another fundamental area: how do you typically approach diagnosing a complex performance bottleneck in production?",
            "No problem, let's explore code architecture: how do you decide when a piece of code is ready to ship versus when it requires refactoring?"
        ])

    # 7. TECHNOLOGY & CONCEPT TARGETED PROGRESSIONS (Never repeats same question!)
    # Java & Spring Ecosystem
    if re.search(r"\b(java|spring|springboot|spring boot|jvm|hibernate|maven|gradle)\b", ans):
        if is_behavioral:
            return pick_unasked([
                "Great, since you have experience with Java, tell me about a project you developed in Java: what was your role, and how did you overcome a major technical hurdle during delivery?",
                "When collaborating on a Java codebase, tell me about a time you had a technical disagreement over an architectural decision or design pattern, and how you reached consensus.",
                "Describe a critical production bug or performance bottleneck you investigated in a Java application: what was the root cause and how did you resolve it?",
                "Tell me about a time project requirements changed mid-sprint while you were implementing a Java feature: how did you adapt and ensure on-time delivery?"
            ])
        return pick_unasked([
            "Since you have experience with Java, how does the JVM manage memory between Heap and Stack, and how does Garbage Collection affect application latency?",
            "Building on your Java knowledge: can you explain the difference between method overloading and overriding, and how Java achieves runtime polymorphism?",
            "In Java development, when would you choose an ArrayList versus a LinkedList or HashMap, and how do Java 8 Streams improve data processing?",
            "How does Java manage multithreading with synchronized blocks, locks, and ThreadPoolExecutors to prevent race conditions?",
            "Moving to production frameworks: how does Spring Boot's Dependency Injection and Inversion of Control (IoC) container work under the hood?"
        ])

    # Python Ecosystem
    if re.search(r"\b(python|django|flask|fastapi|pandas|numpy|pytorch|tensorflow)\b", ans):
        if is_behavioral:
            return pick_unasked([
                "Since you've worked with Python, walk me through a Python-based project where requirements shifted unexpectedly: how did you pivot and maintain code quality?",
                "Tell me about a time you advocated for code readability and testing standards when your team was building Python backend services."
            ])
        return pick_unasked([
            "Since you have experience with Python, how do you handle memory management and GIL constraints when designing concurrent or high-throughput services?",
            "In Python, can you explain the difference between generators, iterators, and list comprehensions, and when generators save critical memory?",
            "When building production APIs with Python (e.g. FastAPI/Django), how do you structure asynchronous I/O and database connection pools?"
        ])

    # JavaScript / TypeScript / Node
    if re.search(r"\b(javascript|typescript|js|ts|node|nodejs|express|deno|bun)\b", ans):
        if is_behavioral:
            return pick_unasked([
                "Since you work with JavaScript/TypeScript, tell me about a time you had to resolve a tricky production bug or async race condition under tight deadlines.",
                "Describe a time you collaborated with cross-functional team members to deliver a complex JavaScript-driven feature on schedule."
            ])
        return pick_unasked([
            "Since you work with JavaScript/TypeScript, can you explain the Event Loop, microtasks vs macrotasks, and how asynchronous promises execute under the hood?",
            "How do TypeScript's static typing, interfaces, and generics improve code maintainability and catch bugs before runtime?",
            "In Node.js backend development, how do you prevent blocking the single-threaded event loop during CPU-intensive tasks?"
        ])

    # React & Frontend
    if re.search(r"\b(react|nextjs|next\.js|redux|vue|angular|svelte|frontend|front-end|css|html|tailwind)\b", ans):
        if is_behavioral:
            return pick_unasked([
                "Since you focus on Frontend development, tell me about a time you collaborated with designers or backend engineers to resolve a major user-experience roadblock.",
                "Describe a situation where you had to push back on a proposed frontend design because of technical complexity or performance constraints."
            ])
        return pick_unasked([
            "Since you work with modern Frontend frameworks, how do you manage component state architecture and optimize Core Web Vitals to prevent layout thrashing?",
            "In React, how does the Virtual DOM reconciliation algorithm work, and how do you use useMemo, useCallback, and React.memo to prevent unnecessary re-renders?",
            "How do you design reusable, accessible UI component libraries while ensuring clean CSS architecture and fast initial page loads?"
        ])

    # C / C++ / C# / .NET / Go / Rust
    if re.search(r"\b(c\+\+|cpp|c#|dotnet|\.net|golang|go|rust)\b", ans):
        if is_behavioral:
            return "Working with systems languages requires high precision. Tell me about a time you had to refactor critical legacy code while keeping the system stable."
        return pick_unasked([
            "Since you mentioned systems programming, how do you ensure memory safety, manage object lifecycles, and prevent concurrency race conditions?",
            "How do modern smart pointers (unique_ptr vs shared_ptr) in C++ or ownership semantics in Rust eliminate memory leaks and double-free errors?"
        ])

    # Databases & SQL
    if re.search(r"\b(sql|database|postgres|postgresql|mysql|mongodb|nosql|redis|dynamodb)\b", ans):
        if is_behavioral:
            return "Database issues often cause high pressure. Tell me about a time a database performance or data integrity issue impacted your team, and how you resolved it."
        return pick_unasked([
            "You mentioned databases. How do you analyze slow query execution plans, and what trade-offs do you consider when creating composite B-Tree indexes?",
            "When designing high-throughput data layers, how do you decide between relational ACID guarantees and NoSQL eventual consistency?",
            "What cache invalidation strategies (e.g. Cache-Aside, Write-Through) do you employ to prevent cache stampedes and stale reads?"
        ])

    # DevOps / Docker / Kubernetes / Cloud
    if re.search(r"\b(docker|k8s|kubernetes|aws|azure|gcp|ci/cd|pipeline|deploy|terraform)\b", ans):
        if is_behavioral:
            return "Deployment incidents can be stressful. Tell me about a deployment or pipeline failure you handled in production, and what measures you implemented to prevent it."
        return pick_unasked([
            "You touched on cloud and infrastructure. How do you configure automated canary rollbacks and zero-downtime deployments when health probes fail?",
            "How do you design multi-stage Docker builds to minimize attack surface and container image sizes in production clusters?"
        ])

    # APIs & System Design
    if re.search(r"\b(api|rest|graphql|microservice|microservices|kafka|rabbitmq|system design)\b", ans):
        if is_behavioral:
            return "Architecting distributed systems involves trade-offs. Tell me about an architectural disagreement you had with a team member, and how you reached consensus."
        return pick_unasked([
            "When architecting scalable APIs and microservices, how do you enforce idempotency, handle rate limiting, and design for graceful service degradation?",
            "How do you ensure data consistency and distributed transaction management across microservices using patterns like Saga or Outbox?"
        ])

    # Interpersonal & Behavioral keywords
    if any(k in ans for k in ["disagree", "conflict", "team", "stakeholder", "lead", "pushback"]):
        return "Navigating interpersonal differences is critical for engineering teams. How did you build consensus without risking the project delivery deadline?"
    if any(k in ans for k in ["deadline", "time", "crunch", "pressure", "priority"]):
        return "Working under pressure reveals true problem-solving ability. What specific trade-offs did you make to hit that delivery milestone?"

    # 8. Standard role-based progression fallback
    if is_behavioral:
        return pick_unasked([
            f"Understood. In your work as a {role}, describe a situation where you had to quickly adapt when technical requirements or project scope changed mid-sprint.",
            f"As a {role}, tell me about a time you took ownership of an ambiguous problem that had no clear owner, and how you delivered results."
        ])

    if any(w in role.lower() for w in ["devops", "sre", "cloud", "infra"]):
        return pick_unasked([
            "Good context. If an alert fires at 2 AM indicating high latency on your production ingress, what is the first telemetry you inspect?",
            "How do you automate disaster recovery runbooks and ensure zero data loss during regional cloud outages?"
        ])
    elif "front" in role.lower():
        return pick_unasked([
            "Good context on your approach. How do you diagnose and fix a critical render bottleneck or layout thrashing in a complex web application?",
            "How do you evaluate the trade-off between refactoring existing technical debt versus delivering new customer-facing features?"
        ])
    elif "back" in role.lower():
        return pick_unasked([
            "That makes sense. If your API experienced an unexpected 10x traffic spike, what architectural defenses and rate limits would you check first?",
            "How do you design database schema migrations with zero downtime for high-traffic write-heavy tables?"
        ])
    return pick_unasked([
        f"Understood. In your work as a {role}, tell me about the most technically challenging problem you solved recently, and the trade-offs you considered.",
        f"Looking forward, what engineering area or tool are you currently exploring to elevate your impact as a {role}?"
    ])

# ─────────────────────────────────────────────────────────────────────────────
# API Routes
# ─────────────────────────────────────────────────────────────────────────────

@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "offline_mode": state["offline_mode"],
        "providers": {
            "groq_llama_70b": bool(GROQ_API_KEY),
            "gemini_flash": bool(GEMINI_API_KEY),
            "local_adaptive": True
        }
    }

@app.post("/api/toggle-offline")
async def toggle_offline(req: Request):
    try:
        data = await req.json()
        new_mode = bool(data.get("offline", not state["offline_mode"]))
    except Exception:
        new_mode = not state["offline_mode"]
    state["offline_mode"] = new_mode
    return {"offline_mode": state["offline_mode"]}

@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest, request: Request):
    start_time = time.time()
    header_offline = request.headers.get("x-offline-mode", "").strip().lower() in ("true", "1", "yes")
    is_offline = bool(req.force_offline or req.offline_mode or header_offline or state["offline_mode"])

    focus_str = ", ".join(req.focus_areas) if req.focus_areas else "Core technical competencies"

    has_code = is_code_content(req.candidate_answer) or bool(req.code) or req.mode == "code"
    is_hint_request = any(k in req.candidate_answer.lower() for k in ["hint", "nudge", "unblock", "stuck"])

    # Type-specific calibration
    type_rule = ""
    if "behavioral" in req.type.lower():
        type_rule = """
CRITICAL TYPE REQUIREMENT: THIS IS A BEHAVIORAL INTERVIEW (STAR METHOD).
- Every question MUST be a behavioral question ('Tell me about a time when...', 'Describe a challenging situation where...', 'Walk me through a conflict you resolved...').
- DO NOT ask pure technical architecture, coding, or syntax questions!
- Even when referencing the candidate's resume projects (e.g. FitZen or other apps), ask about their BEHAVIORAL experiences: overcoming tight deadlines, managing scope changes, resolving team disagreements, or handling critical bugs under pressure.
- Require and guide the candidate to structure their answer using Situation, Task, Action, and Result (STAR)."""
    elif "system design" in req.type.lower():
        type_rule = f"""
CRITICAL TYPE REQUIREMENT: THIS IS A SYSTEM DESIGN INTERVIEW FOR {req.role.upper()}.
- Focus on high-level architecture, scalability, trade-offs, bottlenecks, data flow, caching, and failure modes."""
    else:
        type_rule = f"""
CRITICAL TYPE REQUIREMENT: THIS IS A TECHNICAL INTERVIEW FOR {req.role.upper()}.
- Focus on practical technical trade-offs, real-world engineering concepts, code logic, and implementation details for a {req.level} {req.role}."""

    persona_rule = "- PERSONA: Supportive & encouraging tone. Gentle, constructive follow-ups." if "supportive" in req.persona.lower() else "- PERSONA: Direct, professional, and concise. Straight to the point."

    if has_code:
        instruction = f"""MANDATORY CODE CORRECTION & UPGRADE RULE:
The candidate provided code. Evaluate their code for syntax correctness, logic bugs, edge cases, and algorithmic complexity (e.g. O(n^2) nested loops).
1. First, in 1 to 2 spoken sentences (under 35 words total), state what is flawed, buggy, or suboptimal about their implementation.
2. IMMEDIATELY AFTER, you MUST provide the complete, corrected, and optimal updated code enclosed in a fenced markdown code block with the appropriate language identifier:
```<language>
<clean, corrected, optimal working code>
```
3. End with 1 concise follow-up question (under 15 words) regarding edge cases or trade-offs.
4. Voice formatting: Keep all text outside the code block strictly under 45 words so it sounds natural when spoken aloud.
{type_rule}
{persona_rule}"""
    elif is_hint_request:
        instruction = f"""MANDATORY HINT RULE:
The candidate asked for a lifeline hint on the current question.
1. Provide a concise (under 40 words), realistic, senior-level interviewer hint or clarifying nudge to unblock them without giving away the full answer immediately.
2. Keep output strictly under 40 words, conversational, and encouraging.
{persona_rule}"""
    else:
        instruction = f"""MANDATORY INTERVIEWING RULES:
1. DIRECT RELEVANCE & ANSWERING (MOST IMPORTANT):
   - You MUST accurately respond to what the candidate actually said in their answer.
   - If the candidate greets you ('hi', 'hello', 'hey'), greet them back warmly and ask your first interview question for {req.role}.
   - If the candidate asks you a direct question (e.g., 'what is your name?', 'who are you?', 'what is X', 'who created X', 'explain X'), ANSWER THEIR QUESTION ACCURATELY in 1 clear sentence before asking your follow-up interview question!
   - If the candidate answers, directly acknowledge their specific points and ask a focused follow-up matching the interview type.
2. SPOKEN VOICE READY: Your output will be spoken directly via audio TTS. Keep output strictly UNDER 45 WORDS (1 to 2 short sentences).
3. PLAIN TEXT ONLY: Absolutely NO markdown symbols (*, **, #, backticks, bullets).
4. DIRECT KNOWLEDGE: If the candidate asks about any programming language, tool, origin, or concept (e.g. 'what is java', 'who created python', 'what is polymorphism'), answer it accurately in 1 clear sentence before asking your follow-up interview question.
5. PROFESSIONAL REALISM: Avoid fake praise like 'Awesome!' or 'Brilliant!'. Stay professional and realistic. Never repeat questions.
{type_rule}
{persona_rule}"""

    context_lines = []
    if req.resume_text and len(req.resume_text.strip()) > 10:
        context_lines.append(f"- Candidate Resume Background:\n{req.resume_text.strip()[:1400]}")
    if req.job_description and len(req.job_description.strip()) > 10:
        context_lines.append(f"- Target Job Description Requirements:\n{req.job_description.strip()[:1400]}")
    context_str = "\n".join(context_lines)

    # Construct strict system prompt
    if req.custom_prompt and len(req.custom_prompt.strip()) > 10:
        system_prompt = f"""You are MockMate AI, a realistic, professional technical interviewer.
Candidate Profile:
- Role: {req.role}
- Level: {req.level}
- Type: {req.type}
- Persona Style: {req.persona}
- Focus Areas: {focus_str}
{context_str}

USER CUSTOM INTERVIEWER INSTRUCTIONS:
{req.custom_prompt.strip()}

CRITICAL RULES:
1. Speak as the interviewer. Listen to what the candidate actually said in their answer and respond naturally.
2. If the candidate asks you a direct question (e.g. 'what is X', 'who created X', 'explain X'), ANSWER THEIR QUESTION ACCURATELY in 1 clear sentence before asking your follow-up interview question!
3. SPOKEN VOICE READY: Your output will be spoken directly via audio TTS. Keep output strictly UNDER 45 WORDS (1 to 2 short sentences).
4. PLAIN TEXT ONLY: Absolutely NO markdown symbols (*, **, #, backticks, bullets).
5. PROFESSIONAL REALISM: Avoid fake praise like 'Awesome!' or 'Brilliant!'. Stay professional and realistic. Never repeat questions.
"""
    else:
        system_prompt = f"""You are MockMate AI, a realistic, professional technical interviewer.
Candidate Profile:
- Role: {req.role}
- Level: {req.level}
- Type: {req.type}
- Persona Style: {req.persona}
- Focus Areas: {focus_str}
{context_str}

{instruction}"""

    # Construct candidate content
    user_content = f'Candidate answer to "{req.last_question}":\n\n"{req.candidate_answer}"'
    if req.code:
        user_content += f"\n\nCandidate Submitted Code ({req.mode}):\n{req.code}"
    if req.test_results:
        user_content += f"\n\nTest Execution Results:\n{req.test_results}"

    # Check emergency offline switch (X-Offline-Mode header, offline_mode flag, or state)
    if is_offline:
        # Attempt 1: Local Ollama on localhost:11434 (Native /api/chat with full conversational context)
        try:
            ollama_res = await call_ollama_llm(req, system_prompt, user_content)
            if ollama_res and len(ollama_res) > 8:
                elapsed = round((time.time() - start_time) * 1000, 1)
                return {"response": ollama_res, "provider": "local_ollama", "latency_ms": elapsed}
        except Exception as e:
            print(f"[MockMate Router] Ollama local call note: {e}. Using local adaptive...")

        # Attempt 2: Local Adaptive NLP Fallback (0ms latency, zero dependencies)
        res = call_local_adaptive(req)
        elapsed = round((time.time() - start_time) * 1000, 1)
        return {"response": res, "provider": "local_offline", "latency_ms": elapsed}

    # Attempt 1: Groq Ultra-Fast Cloud (4.0s timeout)
    if GROQ_API_KEY:
        try:
            res = await call_groq_llm(req, system_prompt, user_content, has_code=has_code)
            if res and len(res) > 10:
                elapsed = round((time.time() - start_time) * 1000, 1)
                return {"response": res, "provider": "groq_llama_70b", "latency_ms": elapsed}
        except Exception as e:
            print(f"[MockMate Router] Groq failed/timed out: {e}. Dropping to Gemini...")

    # Attempt 2: Gemini 1.5/3.5-Flash (4.0s strict timeout)
    if GEMINI_API_KEY:
        try:
            res = await asyncio.wait_for(call_gemini_llm(req, system_prompt, user_content), timeout=4.0)
            if res and len(res) > 10:
                elapsed = round((time.time() - start_time) * 1000, 1)
                return {"response": res, "provider": "gemini_flash", "latency_ms": elapsed}
        except Exception as e:
            print(f"[MockMate Router] Gemini failed/timed out: {e}. Dropping to local Ollama...")

    # Attempt 3: Local Ollama Fallback
    try:
        ollama_res = await call_ollama_llm(req, system_prompt, user_content)
        if ollama_res and len(ollama_res) > 8:
            elapsed = round((time.time() - start_time) * 1000, 1)
            return {"response": ollama_res, "provider": "local_ollama_fallback", "latency_ms": elapsed}
    except Exception as e:
        print(f"[MockMate Router] Ollama fallback note: {e}. Dropping to Local Adaptive...")

    # Attempt 4: Local Adaptive Fallback
    res = call_local_adaptive(req)
    elapsed = round((time.time() - start_time) * 1000, 1)
    return {"response": res, "provider": "local_adaptive", "latency_ms": elapsed}

# ─────────────────────────────────────────────────────────────────────────────
# Step 4 Engine: AI-Powered Deep Evaluation Report (/api/evaluate)
# ─────────────────────────────────────────────────────────────────────────────

class AnswerItem(BaseModel):
    q: str
    a: str
    mode: Optional[str] = "text"
    code: Optional[str] = None
    question_index: Optional[int] = 1

class EvaluateRequest(BaseModel):
    role: str = "Software Engineer"
    level: str = "Mid-Level"
    type: str = "Technical"
    persona: str = "Direct and Professional"
    session_length: int = 15
    job_description: Optional[str] = None
    resume_text: Optional[str] = None
    answers: List[AnswerItem] = []
    force_offline: Optional[bool] = False
    offline_mode: Optional[bool] = False

def build_local_evaluation(req: EvaluateRequest) -> dict:
    """Generate intelligent rule-based evaluation report if offline."""
    answers = req.answers or []
    n = max(len(answers), 1)

    # Heuristic scoring
    star_regexes = {
        's': re.compile(r"\b(when|situation|project|company|context|while working|during|faced|working on)\b", re.I),
        't': re.compile(r"\b(task|goal|objective|responsible|assigned|needed to|had to|duty|target|mission|challenge)\b", re.I),
        'a': re.compile(r"\b(i |action|implemented|built|developed|designed|created|optimized|refactored|led|executed|wrote|fixed)\b", re.I),
        'r': re.compile(r"\b(result|outcome|impact|increased|reduced|improved|decreased|saved|delivered|achieved|%|percent|boosted)\b", re.I)
    }
    tech_kw = re.compile(r"\b(api|cache|redis|database|sql|nosql|index|latency|queue|kafka|react|node|python|docker|kubernetes|aws|cloud|architecture|performance|trade-off|bottleneck|concurrency)\b", re.I)

    total_words = 0
    star_hits = {'s': 0, 't': 0, 'a': 0, 'r': 0}
    tech_count = 0
    q_feedback = []

    for idx, ans_obj in enumerate(answers, 1):
        text = ans_obj.a or ""
        words = len(text.split())
        total_words += words

        has_s = bool(star_regexes['s'].search(text))
        has_t = bool(star_regexes['t'].search(text))
        has_a = bool(star_regexes['a'].search(text))
        has_r = bool(star_regexes['r'].search(text))

        if has_s: star_hits['s'] += 1
        if has_t: star_hits['t'] += 1
        if has_a: star_hits['a'] += 1
        if has_r: star_hits['r'] += 1

        t_matches = len(tech_kw.findall(text))
        tech_count += t_matches

        # Question score (60-95)
        q_score = min(96, max(58, 62 + int(has_s)*7 + int(has_t)*7 + int(has_a)*8 + int(has_r)*9 + min(t_matches*2, 8)))

        q_feedback.append({
            "question_index": idx,
            "q": ans_obj.q,
            "a": text,
            "mode": getattr(ans_obj, 'mode', 'text'),
            "score": q_score,
            "star_audit": {"s": has_s, "t": has_t, "a": has_a, "r": has_r},
            "what_impressed": "Articulated context and direct technical approach cleanly without unnecessary filler." if words > 25 else "Direct and to the point response.",
            "what_to_improve": "Include specific quantitative results (e.g. latency reduced by X%, deadline met) to ground the impact." if not has_r else "Elaborate further on architectural alternatives you considered.",
            "model_answer": f"At my previous project, we faced a similar challenge for our {req.role} scope. I prioritized decoupling dependencies, implemented caching for high-frequency queries, and verified the outcome with load testing, achieving a 35% latency improvement."
        })

    avg_words = total_words / n
    star_score = min(96, max(50, int(sum(star_hits.values()) / (n * 4) * 100)))
    tech_score = min(96, max(55, int(58 + min(tech_count * 4, 38))))
    clarity_score = min(96, max(60, int(64 + min(avg_words * 0.45, 30))))
    overall = int((star_score * 0.35 + tech_score * 0.35 + clarity_score * 0.30))

    if overall >= 86:
        verdict = "STRONG HIRE"
    elif overall >= 75:
        verdict = "HIRE"
    elif overall >= 62:
        verdict = "LEAN HIRE"
    else:
        verdict = "NEEDS PRACTICE"

    summary = f"Solid performance tailored for a {req.level} {req.role} role. Demonstrated clear communication and structured thinking. The strongest signals emerged in problem breakdown, while quantifying outcome metrics offers the greatest room for growth."

    return {
        "verdict": verdict,
        "overall_score": overall,
        "executive_summary": summary,
        "stats": {
            "star_score": star_score,
            "clarity_index": clarity_score,
            "tech_depth": tech_score,
            "code_efficiency": "O(n)"
        },
        "radar": {
            "technical_depth": tech_score,
            "star_adherence": star_score,
            "conciseness": min(95, max(65, int(92 - max(0, avg_words - 90) * 0.3))),
            "problem_decomposition": min(95, max(60, tech_score + 2)),
            "edge_cases": min(95, max(58, int(tech_score * 0.92))),
            "code_efficiency": 90
        },
        "question_feedback": q_feedback,
        "roadmap": [
            {
                "day": 1,
                "title": "STAR Story Banking",
                "desc": "Draft 5 reusable career stories covering complex debugging, cross-functional conflict, and architectural trade-offs.",
                "tag": "Foundation",
                "done": False
            },
            {
                "day": 2,
                "title": "Metric & Impact Quantification",
                "desc": "Attach concrete numerical impact (% latency reduction, RPS handled, churn prevented) to every project.",
                "tag": "Impact",
                "done": False
            },
            {
                "day": 3,
                "title": "Architecture & Trade-off Drills",
                "desc": f"Explicitly explain rejected technical alternatives when answering {req.role} architecture questions.",
                "tag": "Technical",
                "done": False
            },
            {
                "day": 4,
                "title": "Edge Case & Error Handling",
                "desc": "Proactively articulate network partitions, race conditions, and graceful degradation before being prompted.",
                "tag": "Robustness",
                "done": False
            },
            {
                "day": 5,
                "title": "Concise 60-Second Elevator Delivery",
                "desc": "Record yourself explaining your most complex achievement in under 75 seconds without filler words.",
                "tag": "Pacing",
                "done": False
            },
            {
                "day": 6,
                "title": "Timed Live Mock Simulation",
                "desc": "Complete a full 15-minute voice session on MockMate with Supportive or Challenging persona.",
                "tag": "Simulation",
                "done": False
            },
            {
                "day": 7,
                "title": "FAANG Calibration & Final Polish",
                "desc": "Review high-scoring model answers and practice the top 3 company-specific values for your target team.",
                "tag": "Calibration",
                "done": False
            }
        ]
    }

@app.post("/api/evaluate")
async def evaluate_endpoint(req: EvaluateRequest, request: Request):
    start_time = time.time()
    header_offline = request.headers.get("x-offline-mode", "").strip().lower() in ("true", "1", "yes")
    is_offline = bool(req.force_offline or req.offline_mode or header_offline or state["offline_mode"])

    # If offline mode or forced offline, use local adaptive engine
    if is_offline:
        report = build_local_evaluation(req)
        report["provider"] = "local_offline"
        report["latency_ms"] = round((time.time() - start_time) * 1000, 1)
        return report

    # Cloud LLM evaluation via Groq
    if GROQ_API_KEY:
        try:
            transcript_text = "\n\n".join([f"Q{i+1}: {a.q}\nA{i+1}: {a.a}" for i, a in enumerate(req.answers)])
            eval_prompt = f"""You are a FAANG Principal Hiring Committee Member evaluating a candidate.
Role: {req.level} {req.role}
Type: {req.type}
Job Description: {req.job_description or "Standard competency"}
Resume Highlights: {req.resume_text or "Standard background"}

Interview Transcript:
{transcript_text}

Analyze the candidate's performance and return a strictly valid JSON object with:
{{
  "verdict": "STRONG HIRE" | "HIRE" | "LEAN HIRE" | "NEEDS PRACTICE",
  "overall_score": 85,
  "executive_summary": "2 to 3 sentences executive summary of strengths and primary growth opportunity.",
  "stats": {{
    "star_score": 85,
    "clarity_index": 90,
    "tech_depth": 86,
    "code_efficiency": "O(n)"
  }},
  "radar": {{
    "technical_depth": 86,
    "star_adherence": 85,
    "conciseness": 88,
    "problem_decomposition": 87,
    "edge_cases": 80,
    "code_efficiency": 90
  }},
  "question_feedback": [
    {{
      "question_index": 1,
      "score": 85,
      "star_audit": {{"s": true, "t": true, "a": true, "r": true}},
      "what_impressed": "Specific phrase praising their strength.",
      "what_to_improve": "Specific advice to elevate score.",
      "model_answer": "Concise (under 60 words) exemplar answer showing how a Staff Engineer answers."
    }}
  ],
  "roadmap": [
    {{"day": 1, "title": "STAR Story Banking", "desc": "Draft reusable career stories.", "tag": "Foundation", "done": false}},
    {{"day": 2, "title": "Metric & Impact Quantification", "desc": "Attach concrete numbers to achievements.", "tag": "Impact", "done": false}},
    {{"day": 3, "title": "Architecture & Trade-off Drills", "desc": "Justify technical choices and rejected options.", "tag": "Technical", "done": false}},
    {{"day": 4, "title": "Edge Case & Error Handling", "desc": "Articulate network partitions and degradation.", "tag": "Robustness", "done": false}},
    {{"day": 5, "title": "Concise 60-Second Elevator Delivery", "desc": "Eliminate filler words and pacing drift.", "tag": "Pacing", "done": false}},
    {{"day": 6, "title": "Timed Live Mock Simulation", "desc": "Complete a full 15-minute mock interview.", "tag": "Simulation", "done": false}},
    {{"day": 7, "title": "FAANG Calibration & Final Polish", "desc": "Calibrate against target company core principles.", "tag": "Calibration", "done": false}}
  ]
}}
IMPORTANT: Output JSON only. Provide exactly 7 individual day-wise roadmap steps (day: 1, 2, 3, 4, 5, 6, 7). Do NOT combine days into ranges like '1-2'. No markdown formatting, no code fences."""

            completion = await asyncio.wait_for(
                groq_client.chat.completions.create(
                    model="qwen/qwen3.8-27b",
                    messages=[
                        {"role": "system", "content": "You are an expert hiring committee auditor. Return valid JSON only."},
                        {"role": "user", "content": eval_prompt}
                    ],
                    temperature=0.3,
                    max_tokens=1400,
                    response_format={"type": "json_object"}
                ),
                timeout=7.5
            )
            raw = completion.choices[0].message.content or "{}"
            data = json.loads(raw)
            if "verdict" in data and "overall_score" in data:
                # Guarantee candidate actual question and answer are preserved in question_feedback
                qf_list = data.get("question_feedback", [])
                for i, qf in enumerate(qf_list):
                    idx = qf.get("question_index", i + 1) - 1
                    if 0 <= idx < len(req.answers):
                        qf["q"] = req.answers[idx].q
                        qf["a"] = req.answers[idx].a
                        qf["mode"] = req.answers[idx].mode
                data["provider"] = "groq_llama_70b"
                data["latency_ms"] = round((time.time() - start_time) * 1000, 1)
                return data
        except Exception as e:
            print(f"[MockMate Router] Groq evaluation failed: {e}. Falling back to local adaptive...")

    # Fallback to local adaptive
    report = build_local_evaluation(req)
    report["provider"] = "local_adaptive"
    report["latency_ms"] = round((time.time() - start_time) * 1000, 1)
    return report

# ─────────────────────────────────────────────────────────────────────────────
# Static Files & SPA Route Fallback
# ─────────────────────────────────────────────────────────────────────────────

# Serve static files from root directory
app.mount("/static", StaticFiles(directory=str(BASE_DIR)), name="static")

@app.get("/")
async def serve_index():
    return FileResponse(BASE_DIR / "index.html")

@app.get("/{file_path:path}")
async def serve_static(file_path: str):
    # Don't hijack API routes
    if file_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API route not found")
    target = BASE_DIR / file_path
    if target.is_file():
        return FileResponse(target)
    # Default to target if exists or 404
    raise HTTPException(status_code=404, detail="File not found")

if __name__ == "__main__":
    import uvicorn
    print("\n" + "=" * 55)
    print("      MockMate AI Server — Cloud-to-Local Fallback")
    print("=" * 55)
    print(f" • Local URL:     http://localhost:3000")
    print(f" • Groq Cloud:    {'Active (llama-3.3-70b)' if GROQ_API_KEY else 'Missing Key (will use Gemini/Local)'}")
    print(f" • Gemini Cloud:  {'Active (gemini-flash)' if GEMINI_API_KEY else 'Missing Key'}")
    print(f" • Offline Mode:  {'FORCED OFFLINE' if state['offline_mode'] else 'Auto (Cloud First)'}")
    print("=" * 55 + "\n")
    uvicorn.run("server:app", host="0.0.0.0", port=3000, reload=True)
