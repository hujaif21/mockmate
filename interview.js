/* ══════════════════════════════════════════════════════════════
   MockMate AI — Interview engine
   • Interview loop (reads role/level/type/persona/focus from setup.html)
   • Retry mode (?retry=1&count=1|2&from=ID&weak=structure): a short round of NEW
     similar questions, then the mini feedback view
   • Saves every finished session to localStorage 'mm-sessions' → feedback.html
   • Voice: real mic level waveform + live speech-to-text (Chrome/Edge)
   • Text: conversational input with live STAR Radar indicator
   • In-Chat Code Intelligence: auto-formats code cards with Big-O badges and copy button
   • Lifeline: "Ask for Hint" realistic senior nudge
   • Offline/Cloud dynamic switch
   ══════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
    'use strict';

    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mark = (px) => `<svg width="${px}" height="${px}" viewBox="0 0 32 32"><use href="#mm-mark"/></svg>`;
    const titleCase = (s) => s.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

    /* ───────────── 1. Session config (from setup page) ───────────── */
    const P = new URLSearchParams(location.search);
    const cfg = {
        sessionId: P.get('session_id') || null,
        role: P.get('role') || 'Frontend Developer',
        level: P.get('level') || '',
        type: P.get('type') || '',
        persona: P.get('persona') || '',
        focus: (P.get('focus') || '').split(',').map((s) => s.trim()).filter(Boolean),
        sessionLength: parseInt(P.get('length') || '30', 10),
        resumeUrl: P.get('resume') || null
    };
    const retry = P.get('retry') === '1';
    if (P.get('offline') === '1') {
        localStorage.setItem('mm_offline_mode', 'true');
    }
    const retryFrom = P.get('from') || null;
    const retryWeak = ['communication', 'structure', 'technical', 'confidence'].includes(P.get('weak')) ? P.get('weak') : 'structure';
    const TOTAL = retry ? Math.min(2, Math.max(1, parseInt(P.get('count') || '1', 10) || 1)) : 8;
    const resumeName = P.get('resume') || sessionStorage.getItem('mm-resume-name') || cfg.resumeUrl || (sessionStorage.getItem('mm-resume-text') ? 'Resume Attached' : null);
    const jdText = sessionStorage.getItem('mm-job-description') || null;

    $('#roleLabel').textContent = retry ? cfg.role + ' · Retry round' : cfg.role;

    // Topbar tags with Resume & JD
    const sessionTags = [cfg.level, cfg.type].filter(Boolean);
    if (resumeName) sessionTags.push(`📄 ${resumeName}`);
    if (jdText) sessionTags.push('🎯 Target JD');
    $('#sessionTags').innerHTML = sessionTags.map((t) => `<span>${esc(titleCase(t))}</span>`).join('');

    $('#personaName').textContent = cfg.persona ? titleCase(cfg.persona) : 'Senior Interviewer';

    // Sidebar Focus chips
    $('#focusChips').innerHTML = cfg.focus.length
        ? cfg.focus.map((f) => `<span>${esc(titleCase(f))}</span>`).join('')
        : '<span class="none">General — all topics</span>';

    // Sidebar Linked Documents Card
    const linkedDocsSection = $('#linkedDocsSection');
    const linkedDocsList = $('#linkedDocsList');
    if (linkedDocsSection && linkedDocsList && (resumeName || jdText)) {
        linkedDocsSection.style.display = 'block';
        let docsHtml = '';
        if (resumeName) {
            docsHtml += `<div class="linked-doc-item"><span><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="currentColor" stroke-width="2"/><polyline points="14 2 14 8 20 8" stroke="currentColor" stroke-width="2"/></svg> ${esc(resumeName)}</span><span class="linked-doc-badge">Active</span></div>`;
        }
        if (jdText) {
            docsHtml += `<div class="linked-doc-item"><span><svg width="14" height="14" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="2"/><path d="m9 12 2 2 4-4" stroke="currentColor" stroke-width="2"/></svg> Target Job Description</span><span class="linked-doc-badge">Active</span></div>`;
        }
        linkedDocsList.innerHTML = docsHtml;
    }
    $('#qTotal').textContent = TOTAL;
    $('#modalTotal').textContent = TOTAL;
    function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

    /* ══════════════════════════════════════════════════════════════
       MockMate AI Engine — Intelligent, Context-Aware Interviewer
       • Direct Gemini API integration (loads key from .env / localStorage / window)
       • Strict interviewer behavior rules:
         - Understands candidate's specific answer & technical choices
         - Natural, concise spoken transition (1-2 sentences, max 50 words)
         - Asks ONE focused question (adaptive follow-up or next core competency)
         - NEVER tutors, explains solutions, gives hints, or reveals rubrics
         - NO fake or excessive praise ("Awesome!", "Perfect!")
         - Handles "I don't know" neutrally and pivots without pressuring
         - Calibrated by Role, Level, Type, Persona, Focus Areas, and Job Description
       • Intelligent Local NLP & Adaptive Competency Fallback Engine
         (ensures realistic interview flow even without API key or offline)
       ══════════════════════════════════════════════════════════════ */
    class MockMateAIEngine {
        constructor(config) {
            this.cfg = config;
            this.apiKey = '';
            this.history = [];
            this.askedQuestions = new Set();
            this.consecutiveFollowUps = 0;
            this.topicIndex = 0;
            this.jobDescription = sessionStorage.getItem('mm-job-description') || '';
            this.resumeText = sessionStorage.getItem('mm-resume-text') || '';
            this.resumeName = sessionStorage.getItem('mm-resume-name') || '';
            this.loadApiKey();
        }

        async loadApiKey() {
            // 1. Check window globals (immediate & synchronous from env.js)
            const winKey = window.MOCKMATE_GEMINI_KEY || window.GEMINI_API_KEY;
            if (winKey && String(winKey).trim() && !String(winKey).includes('<')) {
                this.apiKey = String(winKey).trim();
                try { localStorage.setItem('mm_gemini_api_key', this.apiKey); } catch (_) {}
                return this.apiKey;
            }

            // 2. Check local/session storage
            try {
                const stored = localStorage.getItem('mm_gemini_api_key')
                    || localStorage.getItem('GEMINI_API_KEY')
                    || sessionStorage.getItem('mm_gemini_api_key')
                    || sessionStorage.getItem('GEMINI_API_KEY');

                if (stored && stored.trim() && !stored.includes('<')) {
                    this.apiKey = stored.trim();
                    window.MOCKMATE_GEMINI_KEY = this.apiKey;
                    return this.apiKey;
                }
            } catch (_) {}

            // 3. Fetch .env file with multiple path fallbacks
            for (const path of ['.env', '/.env', './.env']) {
                try {
                    const res = await fetch(path, { cache: 'no-store' });
                    if (res.ok) {
                        const text = await res.text();
                        const m = text.match(/^\s*GEMINI_API_KEY\s*[:=]\s*(.+)$/m);
                        if (m && m[1].trim()) {
                            const clean = m[1].trim().replace(/^["']|["']$/g, '');
                            if (clean && !clean.startsWith('<') && clean.length > 5) {
                                this.apiKey = clean;
                                window.MOCKMATE_GEMINI_KEY = clean;
                                try { localStorage.setItem('mm_gemini_api_key', clean); } catch (_) {}
                                console.log('[MockMate] Gemini API Key loaded from ' + path);
                                return this.apiKey;
                            }
                        }
                    }
                } catch (_) {}
            }
            return '';
        }

        getOpeningQuestion() {
            if (retry) {
                const similarBank = {
                    structure: "Welcome back. Let's focus on structuring answers with the STAR framework. Walk me through a challenging project delivered under a tight deadline: what was the Situation, Task, your specific Action, and the measurable Result?",
                    communication: "Welcome back. Let's focus on clear technical communication. How would you explain the core architecture of your most recent project to a non-technical stakeholder in under two minutes?",
                    technical: "Welcome back. Let's focus on technical depth. Walk me through the most complex architectural decision you made recently, and what performance trade-offs you weighed.",
                    confidence: "Welcome back. Let's focus on leadership and technical conviction. Tell me about a time you had to champion a controversial engineering decision to your team, and how it turned out."
                };
                const q = similarBank[retryWeak] || similarBank.structure;
                this.askedQuestions.add(q.toLowerCase());
                return q;
            }

            const role = this.cfg.role || 'Software Engineer';
            const level = (this.cfg.level || '').toLowerCase();
            const type = (this.cfg.type || '').toLowerCase();

            let q = '';

            // 1. Behavioral Interview Type (Strictly STAR Method)
            if (type.includes('behavioral')) {
                if (this.resumeText) {
                    q = `Welcome to your ${role} behavioral interview. Looking over your experience, tell me about a time on a recent project when you had to navigate a tight deadline, scope change, or technical roadblock: what was your situation and how did you resolve it?`;
                } else if (this.jobDescription) {
                    q = `Welcome to your ${role} behavioral interview. For this role, adaptability and teamwork are key: tell me about a time you had to deliver a critical milestone under pressure or with ambiguous requirements.`;
                } else {
                    q = `Welcome to your ${role} behavioral interview. To start, walk me through a challenging situation on an engineering project where you faced a significant hurdle or conflict: what was your Situation, Task, your specific Action, and the final Result?`;
                }
            }
            // 2. System Design Interview Type
            else if (type.includes('system')) {
                if (this.resumeText) {
                    q = `Welcome to your ${role} system design interview. Looking at your past background, walk me through the architecture of the most scalable or complex system you've contributed to, and the key trade-offs you made.`;
                } else {
                    q = `Welcome to your ${role} system design interview. Today we'll focus on architecture and reliability: how would you approach designing a resilient, high-throughput distributed system for this domain?`;
                }
            }
            // 3. Technical Interview Type
            else {
                if (this.resumeText && this.jobDescription) {
                    q = `Welcome to your ${role} interview. I've analyzed both your resume and the target job description. To start off, walk me through a major technical project from your background that best matches the core requirements of this role.`;
                } else if (this.resumeText) {
                    q = `Welcome to your ${role} interview. Looking over your resume highlights, could you walk me through the most technically challenging project you've built, and the key architectural trade-offs you made?`;
                } else if (this.jobDescription) {
                    q = `Welcome to your ${role} interview. I've tailored our session around your target job description. Could you tell me about your background with these core technologies and the scale of systems you've worked on?`;
                } else if (level.includes('senior') || level.includes('lead') || level.includes('staff')) {
                    q = `Welcome to your ${role} interview. Let's start with your architectural experience — walk me through the most technically complex system you've owned or designed recently, and the core trade-offs you made.`;
                } else if (level.includes('junior') || level.includes('entry') || level.includes('intern')) {
                    q = `Welcome to your ${role} interview. Let's start with your background — can you walk me through a recent project you built that best demonstrates your problem-solving process and technical skills?`;
                } else {
                    q = `Welcome to your ${role} interview. Let's begin with your technical background — can you walk me through the most challenging project you've worked on recently, and the key technical decisions you owned?`;
                }
            }
            this.askedQuestions.add(q.toLowerCase());
            return q;
        }

        cleanResponse(text) {
            if (!text) return '';
            let cleaned = text
                .replace(/```[\s\S]*?```/g, '') // remove code blocks
                .replace(/[*#_~`>]/g, '')        // remove markdown formatting
                .replace(/^[-•\d.]+\s+/gm, '')    // remove bullet points / numbers
                .replace(/\n+/g, ' ')            // single line
                .replace(/\s{2,}/g, ' ')
                .trim();

            // Strip meta commentary or tutor phrases
            cleaned = cleaned
                .replace(/^(Interviewer:|AI Interviewer:|AI:|Here is my response:)\s*/i, '')
                .replace(/\b(as an ai|in this mock interview|according to the rubric)\b/gi, '')
                .trim();

            return cleaned;
        }

        async generateWithGemini(lastQuestion, candidateAnswer, mode, code, signal = null) {
            const key = this.apiKey || await this.loadApiKey();
            if (!key) throw new Error('No API key available');

            const role = this.cfg.role || 'Software Engineer';
            const level = this.cfg.level || 'Mid-Level';
            const type = this.cfg.type || 'Technical';
            const persona = this.cfg.persona || 'Professional and Direct';
            const focus = this.cfg.focus?.length ? this.cfg.focus.join(', ') : 'Core technical competencies';

            const systemInstruction = `You are a realistic, senior technical interviewer conducting a mock interview for MockMate AI.
Candidate Profile:
- Role: ${role}
- Level: ${level}
- Type: ${type}
- Persona Style: ${persona}
- Focus Areas: ${focus}
${this.jobDescription ? `- Target Job Description: ${this.jobDescription.slice(0, 800)}` : ''}

CRITICAL INTERVIEWING RULES (MANDATORY):
1. SPOKEN VOICE SUITABLE: Your response is read aloud to the candidate via audio text-to-speech.
   - Keep your entire output UNDER 50 WORDS (1 to 3 sentences maximum).
   - Plain conversational text only. NEVER use markdown symbols (*, **, #, bullets, code blocks).
2. CONVERSATION STRUCTURE:
   - Sentence 1: A brief natural reaction directly acknowledging the candidate's actual answer or technical point (e.g. "Good point on query planning.", "Understood, that makes sense.", "I see your approach.").
   - Sentence 2: Ask ONE focused follow-up question or advance to the next planned competency for ${role}.
3. NOT A TUTOR:
   - DO NOT explain the answer. DO NOT give solutions, hints, or corrections.
   - DO NOT reveal internal scoring, ratings, or rubrics.
4. NO FAKE PRAISE:
   - Never say "Awesome!", "Brilliant!", "Perfect!", or "Outstanding!". Keep feedback realistic and professional.
5. HANDLE "I DON'T KNOW":
   - If candidate says "I don't know", "not sure", or passes: acknowledge neutrally ("Understood, that is fine.") and ask ONE brief foundational question or move to another topic. Never pressure.
6. HANDLE BRIEF ANSWERS:
   - If candidate's answer was very short, probe for specific trade-offs, edge cases, or metrics.
7. HANDLE IRRELEVANT ANSWERS:
   - Politely redirect back to the topic.
8. ADAPTIVE TOPIC FLOW:
   - Ask at most 1 follow-up on the same topic, then transition to another core competency (architecture, failure modes/debugging, team collaboration/conflict, scalability, or code trade-offs).
   - Never ask a question already asked.`;

            // Prepare conversation contents
            const contents = [];
            for (const h of this.history) {
                contents.push({
                    role: 'model',
                    parts: [{ text: h.q }]
                });
                const userContent = h.mode === 'code' && h.code ? `${h.a}\nCode:\n${h.code}` : h.a;
                contents.push({
                    role: 'user',
                    parts: [{ text: userContent }]
                });
            }

            const currentCandidateText = mode === 'code' && code ? `${candidateAnswer}\nSubmitted Code:\n${code}` : candidateAnswer;
            contents.push({
                role: 'user',
                parts: [{ text: `Candidate answer to "${lastQuestion}":\n\n"${currentCandidateText}"` }]
            });

            const payload = {
                system_instruction: {
                    parts: [{ text: systemInstruction }]
                },
                contents,
                generationConfig: {
                    temperature: 0.65,
                    maxOutputTokens: 600,
                    topP: 0.95
                }
            };

            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${encodeURIComponent(key)}`;
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': key
                },
                body: JSON.stringify(payload),
                signal: signal || undefined
            });

            if (!res.ok) {
                const errBody = await res.text();
                console.error('[MockMate] Gemini API error response:', res.status, errBody);
                throw new Error(`Gemini API HTTP ${res.status}: ${errBody}`);
            }

            const data = await res.json();
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!text) throw new Error('Empty response from Gemini');

            const clean = this.cleanResponse(text);
            return clean;
        }

        generateLocalAdaptiveQuestion(lastQuestion, candidateAnswer, cfg) {
            const ans = (candidateAnswer || '').trim().toLowerCase();
            const wordCount = ans.split(/\s+/).filter(Boolean).length;
            const role = (cfg.role || '').toLowerCase();
            const level = (cfg.level || '').toLowerCase();

            const askedSet = this.askedQuestions;
            const pickUnasked = (options) => {
                for (const opt of options) {
                    if (!askedSet.has(opt.trim().toLowerCase())) {
                        askedSet.add(opt.trim().toLowerCase());
                        return opt;
                    }
                }
                const last = options[options.length - 1];
                askedSet.add(last.trim().toLowerCase());
                return last;
            };

            // Check 0: Candidate asking a question back to interviewer (Origins / Creators / Definitions)
            if (/\b(who (is )?(created|made|invented|founded|designed|developed)|who was the (creator|founder|inventor)|origin of|history of)\b/i.test(ans)) {
                if (/java/i.test(ans)) {
                    return pickUnasked([
                        "Java was created by James Gosling and his team at Sun Microsystems in 1995. Now, turning to OOP: how does Java achieve runtime polymorphism with method overriding?",
                        "Java was originally developed by James Gosling at Sun Microsystems. Building on your Java experience: can you explain how Java's Garbage Collection works in the Heap memory?",
                        "James Gosling created Java back in 1995 at Sun Microsystems. Moving forward: how do you utilize Java Collections and Streams for high-performance data processing?"
                    ]);
                }
                if (/python/i.test(ans)) {
                    return pickUnasked([
                        "Python was created by Guido van Rossum and released in 1991. Moving back to architecture: how do you handle concurrency and the Global Interpreter Lock (GIL) in Python?",
                        "Guido van Rossum developed Python in the late 1980s. Let's look at code design: when would you choose list comprehensions and generators over traditional loops?"
                    ]);
                }
                if (/javascript|js/i.test(ans)) {
                    return pickUnasked([
                        "JavaScript was created by Brendan Eich at Netscape in 1995. Turning back to modern development: can you explain the Event Loop and microtask queue in JavaScript?",
                        "Brendan Eich created JavaScript in 1995. How do you leverage modern ES6+ features like Promises and async/await to handle asynchronous tasks?"
                    ]);
                }
                if (/react/i.test(ans)) {
                    return pickUnasked([
                        "React was created by Jordan Walke at Meta in 2013. Returning to components: how does the Virtual DOM reconciliation algorithm optimize browser re-renders?",
                        "Jordan Walke developed React at Facebook in 2013. How do you prevent unnecessary component re-renders using useMemo, useCallback, and React.memo?"
                    ]);
                }
                return "As your interviewer, I'm here to evaluate your technical background, but to answer briefly: that's a key industry milestone! Let's continue with our evaluation: can you walk me through your most complex project?";
            }

            // Check 0.5: Candidate asking for a concept definition or explanation ("what is X", "explain X", "tell me about X", "difference between X and Y", "how does X work")
            if (/\b(what (is|are|does)|explain|tell me about|how does .* work|define|definition of|difference between|compare)\b/i.test(ans)) {
                if (/java/i.test(ans)) {
                    return pickUnasked([
                        "Java is an object-oriented, class-based language designed to run platform-independently on the JVM. Turning to core concepts: how does Java achieve runtime polymorphism with method overriding?",
                        "Java is a strongly-typed language that compiles to bytecode executed by the Java Virtual Machine. In your experience, how does Java manage memory between Heap and Stack?",
                        "Java is a versatile OOP language widely used for enterprise systems. How do you utilize Java Collections and Streams for efficient data processing?"
                    ]);
                }
                if (/python/i.test(ans)) {
                    return pickUnasked([
                        "Python is a high-level, interpreted programming language known for readability, dynamic typing, and rapid development. How do you handle concurrency and the Global Interpreter Lock (GIL) in Python?",
                        "Python is a dynamically-typed, multi-paradigm language. In production code, when would you choose list comprehensions and generators over traditional loops?"
                    ]);
                }
                if (/javascript|js/i.test(ans)) {
                    return pickUnasked([
                        "JavaScript is a lightweight, single-threaded, event-driven scripting language that powers web browsers and Node.js. Can you explain the Event Loop and microtask queue in JavaScript?",
                        "JavaScript is the core language of the modern web. How do you leverage Promises and async/await to handle asynchronous API calls without callback hell?"
                    ]);
                }
                if (/react/i.test(ans)) {
                    return pickUnasked([
                        "React is a declarative, component-based JavaScript library for building user interfaces using a Virtual DOM. How do you prevent unnecessary component re-renders using useMemo, useCallback, and React.memo?",
                        "React is a UI library maintained by Meta that uses one-way data binding and reusable components. How do you manage global state between Redux, Zustand, or Context API?"
                    ]);
                }
                if (/c\+\+|cpp/i.test(ans)) {
                    return pickUnasked([
                        "C++ is a compiled, high-performance language providing low-level memory control and object-oriented features. How do you manage object lifecycles using RAII and smart pointers in modern C++?",
                        "C++ is an extension of C featuring classes, templates, and operator overloading. How does C++ handle memory layout and virtual method dispatch tables (vtables)?"
                    ]);
                }
                if (/sql|database|db|postgres|mysql/i.test(ans)) {
                    return pickUnasked([
                        "SQL is the standard language for querying and managing relational databases. How do you analyze execution plans and optimize slow queries using composite indexes?",
                        "A relational database organizes data into structured tables with ACID guarantees. How do you design normalized database schemas to prevent redundancy?"
                    ]);
                }
                if (/docker|container/i.test(ans)) {
                    return pickUnasked([
                        "Docker is a containerization platform that packages applications and dependencies into lightweight, isolated containers. How do you structure multi-stage Docker builds to keep production images minimal and secure?",
                        "Docker virtualizes the operating system using Linux cgroups and namespaces. How do you manage multi-container applications using Docker Compose?"
                    ]);
                }
                if (/kubernetes|k8s/i.test(ans)) {
                    return pickUnasked([
                        "Kubernetes is an open-source container orchestration engine that automates container deployment, scaling, and self-healing. How do you configure Pod resource limits, readiness probes, and Deployments for high availability?",
                        "Kubernetes manages clusters of containerized applications across worker nodes. How do you handle rolling updates and zero-downtime deployments in Kubernetes?"
                    ]);
                }
                if (/api|rest|restful/i.test(ans)) {
                    return pickUnasked([
                        "REST is an architectural style for network APIs using stateless communication and standard HTTP methods like GET, POST, PUT, and DELETE. How do you ensure your RESTful API endpoints are idempotent?",
                        "An API allows different software applications to communicate using structured contracts. How do you handle authentication, rate limiting, and versioning across public APIs?"
                    ]);
                }
                if (/graphql/i.test(ans)) {
                    return pickUnasked([
                        "GraphQL is a query language for APIs providing clients the exact data requested and minimizing over-fetching. When would you choose GraphQL over a standard REST architecture?"
                    ]);
                }
                if (/microservice|microservices/i.test(ans)) {
                    return pickUnasked([
                        "Microservices architecture structures an application as a collection of loosely coupled, independently deployable services. How do you handle distributed transactions and service failure across microservices?",
                        "Microservices break monoliths into modular business domains. How do you implement asynchronous event-driven messaging with Kafka or RabbitMQ between services?"
                    ]);
                }
                if (/git/i.test(ans)) {
                    return pickUnasked([
                        "Git is a distributed version control system tracking source code modifications across branches. What is the key difference between git merge and git rebase, and how do you resolve merge conflicts?",
                        "Git provides distributed history and branch management. How do you structure your team's Git workflow to ensure clean, reviewable pull requests?"
                    ]);
                }
                if (/oop|object oriented/i.test(ans)) {
                    return pickUnasked([
                        "Object-Oriented Programming (OOP) is a paradigm organized around objects containing data and methods, centered on encapsulation, abstraction, inheritance, and polymorphism. How do you apply these principles in your design?",
                        "OOP structures software into modular, reusable classes. Can you explain the difference between abstraction and encapsulation with a practical example?"
                    ]);
                }
                if (/polymorphism/i.test(ans)) {
                    return pickUnasked([
                        "Polymorphism is an OOP principle allowing objects of different classes to respond to the same method call, either at compile-time (overloading) or runtime (overriding). How do you use polymorphism in your code?",
                        "Polymorphism lets you write generic code that operates on common interfaces rather than concrete implementations. How does dynamic method dispatch work in your favorite language?"
                    ]);
                }
                if (/inheritance/i.test(ans)) {
                    return pickUnasked([
                        "Inheritance allows a child class to inherit fields and methods from a parent class to promote code reuse. Why do modern software design patterns often favor composition over inheritance?"
                    ]);
                }
                if (/star|star method|star format/i.test(ans)) {
                    return pickUnasked([
                        "The STAR method is a structured framework for answering behavioral interview questions: Situation, Task, Action, and Result. Could you walk me through a challenging project using the STAR structure?"
                    ]);
                }
                if (/ci\/cd|cicd|pipeline/i.test(ans)) {
                    return pickUnasked([
                        "CI/CD automates building, testing, and deploying code changes to production reliably. How have you configured automated testing and deployment pipelines in GitHub Actions or Jenkins?"
                    ]);
                }
                return pickUnasked([
                    "In software engineering, that is a fundamental technical concept. Moving forward in our interview: how have you practically applied or worked with this in your recent projects?",
                    "That's an important topic in modern application development. Can you share how you've approached this in your coursework or professional work?"
                ]);
            }

            // Check 1: "I don't know" / "not sure" / "pass"
            const isIdk = /^(i('?m| am)?\s*(don'?t|do not)\s*know|no\s*idea|not\s*sure|skip|pass|haven'?t\s*(used|worked|done)|can'?t\s*recall|no\s*clue)/i.test(ans) || ans === 'idk';
            if (isIdk) {
                this.consecutiveFollowUps = 0;
                this.topicIndex++;
                const pivots = [
                    "Understood, that's completely fine. Let's look at another fundamental area: how do you typically approach debugging a complex issue in production?",
                    "No problem, let's take a different angle. Can you describe a time you had to learn an unfamiliar technology or tool quickly under deadline pressure?",
                    "Fair enough, let's move forward. How do you approach writing automated tests to ensure your core features don't break as the codebase evolves?",
                    "That's completely reasonable. Let's shift to system architecture: if your application experienced a sudden 10x traffic spike, what component would you examine first?"
                ];
                return pickUnasked(pivots);
            }

            // Check 2: Extract technical concepts & ask targeted follow-up (Takes priority over generic probes)
            if (this.consecutiveFollowUps < 2) {
                const isBehavioral = String(this.cfg.type || '').toLowerCase().includes('behavioral');

                // Java & Spring
                if (/\b(java|spring|springboot|spring boot|jvm|hibernate|maven|gradle)\b/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return isBehavioral
                        ? pickUnasked([
                            "Great, since you have experience with Java, tell me about a project you developed in Java: what was your role, and how did you overcome a major technical hurdle during delivery?",
                            "When collaborating on a Java codebase, tell me about a time you had a technical disagreement over an architectural decision or design pattern, and how you reached consensus.",
                            "Describe a critical production bug or performance bottleneck you investigated in a Java application: what was the root cause and how did you resolve it?",
                            "Tell me about a time project requirements changed mid-sprint while you were implementing a Java feature: how did you adapt and ensure on-time delivery?"
                        ])
                        : pickUnasked([
                            "Since you have experience with Java, how does the JVM manage memory between Heap and Stack, and how does Garbage Collection affect application latency?",
                            "Building on your Java knowledge: can you explain the difference between method overloading and overriding, and how Java achieves runtime polymorphism?",
                            "In Java development, when would you choose an ArrayList versus a LinkedList or HashMap, and how do Java 8 Streams improve data processing?",
                            "How does Java manage multithreading with synchronized blocks, locks, and ThreadPoolExecutors to prevent race conditions?",
                            "Moving to production frameworks: how does Spring Boot's Dependency Injection and Inversion of Control (IoC) container work under the hood?"
                        ]);
                }

                // Python Ecosystem
                if (/\b(python|django|flask|fastapi|pandas|numpy|pytorch|tensorflow)\b/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return isBehavioral
                        ? pickUnasked([
                            "Since you've worked with Python, walk me through a Python-based project where requirements shifted unexpectedly: how did you pivot and maintain code quality?",
                            "Tell me about a time you advocated for code readability and testing standards when your team was building Python backend services."
                        ])
                        : pickUnasked([
                            "Since you have experience with Python, how do you handle memory management and GIL constraints when designing concurrent or high-throughput services?",
                            "In Python, can you explain the difference between generators, iterators, and list comprehensions, and when generators save critical memory?",
                            "When building production APIs with Python (e.g. FastAPI/Django), how do you structure asynchronous I/O and database connection pools?"
                        ]);
                }

                // JavaScript / TypeScript / Node
                if (/\b(javascript|typescript|js|ts|node|nodejs|express|deno|bun)\b/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return isBehavioral
                        ? pickUnasked([
                            "Since you work with JavaScript/TypeScript, tell me about a time you had to resolve a tricky production bug or async race condition under tight deadlines.",
                            "Describe a time you collaborated with cross-functional team members to deliver a complex JavaScript-driven feature on schedule."
                        ])
                        : pickUnasked([
                            "Since you work with JavaScript/TypeScript, can you explain the Event Loop, microtasks vs macrotasks, and how asynchronous promises execute under the hood?",
                            "How do TypeScript's static typing, interfaces, and generics improve code maintainability and catch bugs before runtime?",
                            "In Node.js backend development, how do you prevent blocking the single-threaded event loop during CPU-intensive tasks?"
                        ]);
                }

                // React & Frontend Frameworks
                if (/\b(react|nextjs|next\.js|redux|vue|angular|svelte|frontend|front-end|css|html|tailwind)\b/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return isBehavioral
                        ? pickUnasked([
                            "Since you focus on Frontend development, tell me about a time you collaborated with designers or backend engineers to resolve a major user-experience roadblock.",
                            "Describe a situation where you had to push back on a proposed frontend design because of technical complexity or performance constraints."
                        ])
                        : pickUnasked([
                            "Since you work with modern Frontend frameworks, how do you manage component state architecture and optimize Core Web Vitals to prevent layout thrashing?",
                            "In React, how does the Virtual DOM reconciliation algorithm work, and how do you use useMemo, useCallback, and React.memo to prevent unnecessary re-renders?",
                            "How do you design reusable, accessible UI component libraries while ensuring clean CSS architecture and fast initial page loads?"
                        ]);
                }

                // C / C++ / C# / .NET / Go / Rust
                if (/\b(c\+\+|cpp|c#|dotnet|\.net|golang|go|rust)\b/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return pickUnasked([
                        "Since you mentioned systems programming, how do you ensure memory safety, manage object lifecycles, and prevent concurrency race conditions?",
                        "How do modern smart pointers (unique_ptr vs shared_ptr) in C++ or ownership semantics in Rust eliminate memory leaks and double-free errors?"
                    ]);
                }

                // Databases & SQL
                if (/\b(sql|database|postgres|postgresql|mysql|mongodb|nosql|redis|dynamodb)\b/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return pickUnasked([
                        "You mentioned databases. How do you analyze slow query execution plans, and what trade-offs do you consider when creating composite B-Tree indexes?",
                        "When designing high-throughput data layers, how do you decide between relational ACID guarantees and NoSQL eventual consistency?",
                        "What cache invalidation strategies (e.g. Cache-Aside, Write-Through) do you employ to prevent cache stampedes and stale reads?"
                    ]);
                }

                // DevOps / Cloud / CI/CD
                if (/\b(docker|k8s|kubernetes|aws|azure|gcp|ci\/cd|pipeline|deploy|terraform)\b/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return pickUnasked([
                        "You touched on cloud and infrastructure. How do you configure automated canary rollbacks and zero-downtime deployments when health probes fail?",
                        "How do you design multi-stage Docker builds to minimize attack surface and container image sizes in production clusters?"
                    ]);
                }

                // APIs & System Design
                if (/\b(api|rest|graphql|microservice|microservices|kafka|rabbitmq|system design)\b/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return pickUnasked([
                        "When architecting scalable APIs and microservices, how do you enforce idempotency, handle rate limiting, and design for graceful service degradation?",
                        "How do you ensure data consistency and distributed transaction management across microservices using patterns like Saga or Outbox?"
                    ]);
                }

                // Interpersonal / Conflict
                if (/\b(disagree|conflict|teammate|pushback|stakeholder|team)\b/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return pickUnasked([
                        "You mentioned navigating that difference with your team. How did you build consensus without delaying the delivery timeline?",
                        "Tell me about a time you received constructive criticism from a senior engineer or lead. How did you process it and apply the feedback?"
                    ]);
                }

                // Performance
                if (/\b(perf|speed|latency|slow|bundle|render|optimize)\b/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return pickUnasked([
                        "You mentioned optimizing performance. What specific profiler tools or telemetry did you use to measure the before and after?",
                        "When diagnosing performance bottlenecks, how do you isolate database query latency from application runtime and network serialization?"
                    ]);
                }
            }

            // Check 3: Very brief answer without specific tech keywords (< 10 words)
            if (wordCount > 0 && wordCount < 10 && this.consecutiveFollowUps < 1) {
                this.consecutiveFollowUps++;
                const probe = "Thanks for that initial summary. Could you elaborate on the specific trade-offs you considered and what edge cases you had to account for?";
                this.askedQuestions.add(probe.toLowerCase());
                return probe;
            }

            // Check 4: Progression to Next Planned Competency
            this.consecutiveFollowUps = 0;
            this.topicIndex++;

            // Competency tracks by role
            const competencyTracks = {
                frontend: [
                    "Good context on your approach. Let's talk about performance: how do you diagnose and fix a critical render bottleneck or layout thrashing in a web app?",
                    "That makes sense. Shifting to state architecture: how do you decide between local component state, server state caching, and global state?",
                    "Understood. Moving onto collaboration: tell me about a time you had a technical disagreement with a backend engineer or designer. How did you resolve it?",
                    "Solid. Now imagine user traffic spikes 10x during a product launch — what frontend or CDN failure modes would you proactively protect against?",
                    "Interesting perspective. How do you evaluate the trade-off between refactoring technical debt versus shipping new product features?",
                    "Great. To wrap up: what is a technology or engineering practice you're actively exploring, and how are you applying it?"
                ],
                backend: [
                    "Understood. Let's dive into data reliability: how would you design a caching layer for a high-concurrency read-heavy service without serving stale data?",
                    "Good approach. When designing REST or gRPC APIs, how do you handle backwards compatibility and versioning across multiple active client versions?",
                    "That makes sense. Describe a high-severity production incident you investigated. What was the root cause, and how did you resolve it?",
                    "Solid context. Tell me about a time you had a disagreement with a team member over an architectural decision. How did you handle it?",
                    "Understood. If database connections max out during a sudden traffic spike, what architectural defenses would you put in place first?",
                    "Great. To conclude: where do you want to grow next as a backend engineer, and what skills are you currently developing?"
                ],
                general: [
                    "That gives clear insight into your project. What was the most difficult technical trade-off you faced on that initiative, and why?",
                    "Understood. Tell me about a critical bug or production issue that took significant effort to diagnose. What did you learn from it?",
                    "Makes sense. Tell me about a time you delivered under a tight deadline. How did you prioritize tasks and communicate risks to stakeholders?",
                    "Good perspective. If system traffic suddenly increased by 10x, what components would you monitor first, and how would you scale them?",
                    "Understood. How do you personally decide when code needs to be refactored versus when it is good enough to ship?",
                    "To wrap up our interview: what is an engineering area you are currently deepening your expertise in, and why does it interest you?"
                ]
            };

            const trackKey = role.includes('front') ? 'frontend' : (role.includes('back') ? 'backend' : 'general');
            const track = competencyTracks[trackKey] || competencyTracks.general;

            for (const q of track) {
                if (!this.askedQuestions.has(q.toLowerCase())) {
                    this.askedQuestions.add(q.toLowerCase());
                    return q;
                }
            }

            // Fallback if all standard questions exhausted
            const genericClosing = "That provides great context on your experience. Looking ahead, what engineering challenge are you most excited to tackle in your next role?";
            this.askedQuestions.add(genericClosing.toLowerCase());
            return genericClosing;
        }

        async generateNextQuestion(lastQuestion, candidateAnswer, cfg, meta = {}) {
            const externalSignal = meta.signal || null;
            if (externalSignal?.aborted) {
                throw new DOMException('Aborted', 'AbortError');
            }

            // Record answer in history
            this.history.push({
                q: lastQuestion,
                a: candidateAnswer,
                mode: meta.mode || 'text',
                code: meta.code || null
            });

            const isOffline = (localStorage.getItem('mm_offline_mode') === 'true') || Boolean(window.MOCKMATE_FORCE_OFFLINE);

            // 1. Try our Unified Python Backend Router first (/api/chat)
            try {
                const headers = { 'Content-Type': 'application/json' };
                if (isOffline) {
                    headers['X-Offline-Mode'] = 'true';
                }

                const payload = {
                    role: cfg.role || 'Software Engineer',
                    level: cfg.level || 'Mid-Level',
                    type: cfg.type || 'Technical',
                    persona: cfg.persona || 'Direct and Professional',
                    focus_areas: cfg.focus || [],
                    job_description: this.jobDescription || null,
                    resume_text: this.resumeText || null,
                    last_question: lastQuestion,
                    candidate_answer: candidateAnswer,
                    history: this.history,
                    mode: meta.mode || 'text',
                    code: meta.code || null,
                    test_results: meta.testResults || lastRun || null,
                    force_offline: isOffline,
                    offline_mode: isOffline,
                    custom_prompt: localStorage.getItem('mm_custom_prompt') || ''
                };

                // Optimized timeout: 20s for local offline CPU execution, 7s for cloud
                const controller = new AbortController();
                const timeoutMs = isOffline ? 20000 : 7000;
                const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
                const onExternalAbort = () => controller.abort();
                if (externalSignal) {
                    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
                }

                try {
                    const res = await fetch('/api/chat', {
                        method: 'POST',
                        headers,
                        body: JSON.stringify(payload),
                        signal: controller.signal
                    });

                    if (res.ok) {
                        const data = await res.json();
                        if (externalSignal?.aborted) {
                            this.history.pop();
                            throw new DOMException('Aborted', 'AbortError');
                        }
                        if (data && data.response && data.response.length > 5) {
                            this.askedQuestions.add(data.response.toLowerCase());
                            console.log(`[MockMate Router] Provider: ${data.provider} | Latency: ${data.latency_ms}ms`);
                            return data.response;
                        }
                    }
                } finally {
                    clearTimeout(timeoutId);
                    if (externalSignal) {
                        externalSignal.removeEventListener('abort', onExternalAbort);
                    }
                }
            } catch (err) {
                if (externalSignal?.aborted) {
                    this.history.pop();
                    throw new DOMException('Aborted', 'AbortError');
                }
                const isTimeout = err.name === 'AbortError';
                console.log('[MockMate Router]', isTimeout ? 'Fast failover to instant local engine.' : 'Using instant local engine.');
            }

            if (externalSignal?.aborted) {
                this.history.pop();
                throw new DOMException('Aborted', 'AbortError');
            }

            // 2. Client-side Gemini fallback (Only in Cloud Mode and when online)
            if (!isOffline && navigator.onLine) {
                try {
                    const geminiResp = await this.generateWithGemini(lastQuestion, candidateAnswer, meta.mode, meta.code, externalSignal);
                    if (externalSignal?.aborted) {
                        this.history.pop();
                        throw new DOMException('Aborted', 'AbortError');
                    }
                    if (geminiResp && geminiResp.length > 15) {
                        this.askedQuestions.add(geminiResp.toLowerCase());
                        console.log('[MockMate] Generated response using Client Gemini');
                        return geminiResp;
                    }
                } catch (err) {
                    if (externalSignal?.aborted || err?.name === 'AbortError') {
                        this.history.pop();
                        throw new DOMException('Aborted', 'AbortError');
                    }
                    console.log('[MockMate] Using local adaptive engine:', err.message);
                }
            }

            if (externalSignal?.aborted) {
                this.history.pop();
                throw new DOMException('Aborted', 'AbortError');
            }

            // 3. Client-side local adaptive fallback (Instant 0ms response)
            const fallbackResp = this.generateLocalAdaptiveQuestion(lastQuestion, candidateAnswer, cfg);
            return fallbackResp;
        }
    }

    const aiEngine = new MockMateAIEngine(cfg);
    let currentQuestionText = aiEngine.getOpeningQuestion();
    window.MockMate = {
        aiEngine,
        setApiKey: (k) => {
            const clean = String(k || '').trim();
            localStorage.setItem('mm_gemini_api_key', clean);
            window.MOCKMATE_GEMINI_KEY = clean;
            aiEngine.apiKey = clean;
            console.log('[MockMate] API Key set successfully:', clean.slice(0, 8) + '…');
        }
    };

    /* ───────────── 2. Elements & state ───────────── */
    const workspace = $('#workspace');
    const chatHistory = $('#chatHistory');
    const inputDock = $('#inputDock');
    const submitBtn = $('#submitBtn');
    const submitLabel = $('#submitLabel');
    const textInput = $('#textInput');
    const tabs = $$('.mode-tab');
    const toastEl = $('#toast');

    let currentMode = 'text';
    let questionCount = 1;
    let answered = 0;
    let busy = false;
    let sessionReady = false;
    let sessionUser = null;
    let displayedQuestionIndex = 0;
    let lastRun = null; // { passed, total }
    const answers = [];
    let voiceUsed = false;
    const persistenceStatus = $('#persistenceStatus');
    let speechRequestId = 0;
    let speechAudio = null;
    let speechAudioUrl = null;
    let generationSeq = 0;
    let activeAbortController = null;
    let activeTypingCancel = null;

    function abortOngoingGeneration() {
        generationSeq++;
        if (activeAbortController) {
            try { activeAbortController.abort(); } catch (_) {}
            activeAbortController = null;
        }
        if (activeTypingCancel) {
            try { activeTypingCancel(); } catch (_) {}
            activeTypingCancel = null;
        }
        stopQuestionSpeech();
        $$('.typing', chatHistory).forEach((el) => {
            const bubble = el.closest('.chat-bubble');
            if (bubble) bubble.remove();
        });
    }

    function setPersistenceStatus(message, isError = false) {
        persistenceStatus.hidden = !message;
        persistenceStatus.textContent = message || '';
        persistenceStatus.classList.toggle('error', isError);
    }

    function createSessionId() {
        return 's' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
    }

    /* ───── Helper to ensure Supabase client is ready ───── */
    async function waitForSupabaseClient() {
        if (window.mockmateSupabase) return window.mockmateSupabase;
        for (let i = 0; i < 30; i++) {
            await new Promise(r => setTimeout(r, 70));
            if (window.mockmateSupabase) return window.mockmateSupabase;
        }
        return window.mockmateSupabase || null;
    }

    async function initializeInterviewSession() {
        submitBtn.disabled = true;
        inputDock.classList.add('locked');
        const isOfflineMode = (localStorage.getItem('mm_offline_mode') === 'true') || !navigator.onLine;
        if (isOfflineMode) {
            if (!cfg.sessionId) cfg.sessionId = createSessionId();
            sessionReady = true;
            submitBtn.disabled = false;
            inputDock.classList.remove('locked');
            setPersistenceStatus('Running in Local Offline Mode.');
            setTimeout(() => setPersistenceStatus(''), 3000);
            return;
        }

        setPersistenceStatus('Connecting to database…');
        try {
            const client = await waitForSupabaseClient();
            if (!client || !window.isSupabaseConfigured()) {
                if (!cfg.sessionId) cfg.sessionId = createSessionId();
                sessionReady = true;
                submitBtn.disabled = false;
                inputDock.classList.remove('locked');
                setPersistenceStatus('Running in local mode — cloud offline.');
                setTimeout(() => setPersistenceStatus(''), 4000);
                return;
            }

            const { data: { session }, error: authError } = await client.auth.getSession();
            if (authError) console.warn('[MockMate] Auth check warning:', authError.message);

            if (!cfg.sessionId) cfg.sessionId = createSessionId();

            let targetUserId = null;
            if (session?.user?.id) {
                targetUserId = session.user.id;
                sessionUser = session.user;
                // Auto-upsert into profiles if needed to guarantee no FK violation
                try {
                    await client.from('profiles').upsert({
                        id: session.user.id,
                        name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Candidate',
                        email: session.user.email || 'user@mockmate.ai'
                    }, { onConflict: 'id' });
                } catch (_) {}
            }

            const sessionRecord = {
                id: cfg.sessionId,
                user_id: targetUserId,
                role: cfg.role,
                level: cfg.level || null,
                type: cfg.type || null,
                persona: cfg.persona || null,
                session_length: cfg.sessionLength || 30,
                focus_areas: cfg.focus || [],
                job_description: sessionStorage.getItem('mm-job-description') || null,
                resume_url: cfg.resumeUrl || null,
                resume_name: sessionStorage.getItem('mm-resume-name') || null,
                resume_text: sessionStorage.getItem('mm-resume-text') || null,
                voice: false,
                duration_sec: 0,
                total: TOTAL,
                retry_of: retry ? retryFrom : null
            };

            const { data: existing, error: lookupError } = await client
                .from('interview_sessions')
                .select('id, created_at')
                .eq('id', cfg.sessionId)
                .order('created_at', { ascending: false })
                .order('id', { ascending: true })
                .maybeSingle();

            if (lookupError) console.warn('[MockMate] Lookup notice:', lookupError.message);

            if (!existing) {
                const { error: insertError } = await client.from('interview_sessions').insert(sessionRecord);
                if (insertError) {
                    console.warn('[MockMate] Session initial insert note:', insertError.message);
                    // If insert failed due to user_id FK, fallback to guest session (user_id: null)
                    if (targetUserId) {
                        sessionRecord.user_id = null;
                        const { error: retryErr } = await client.from('interview_sessions').insert(sessionRecord);
                        if (!retryErr) console.log('[MockMate] Session saved with guest fallback:', cfg.sessionId);
                    }
                } else {
                    console.log('[MockMate] Interview session saved to Supabase:', cfg.sessionId);
                }
            } else {
                console.log('[MockMate] Session already exists in Supabase:', cfg.sessionId);
            }

            sessionReady = true;
            submitBtn.disabled = false;
            inputDock.classList.remove('locked');
            setPersistenceStatus('Supabase Connected ✓');
            setTimeout(() => setPersistenceStatus(''), 3500);
        } catch (error) {
            console.error('[MockMate] Session init error:', error);
            if (!cfg.sessionId) cfg.sessionId = createSessionId();
            sessionReady = true;
            submitBtn.disabled = false;
            inputDock.classList.remove('locked');
            setPersistenceStatus('Saved locally.');
            setTimeout(() => setPersistenceStatus(''), 3000);
        }
    }

    function toast(msg, ms = 2800) {
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toast.t);
        toast.t = setTimeout(() => toastEl.classList.remove('show'), ms);
    }

    /* ───────────── 3. Progress segments + timer + notes ───────────── */
    const segs = $('#progressSegs');
    segs.innerHTML = '<i></i>'.repeat(TOTAL);
    function updateProgress() {
        $('#qCount').textContent = questionCount;
        $$('i', segs).forEach((el, i) => el.classList.toggle('on', i < questionCount));
    }
    updateProgress();

    let sec = 0;
    setInterval(() => {
        sec++;
        $('#sessionTimer').textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
    }, 1000);

    const notes = $('#notesArea');
    try { notes.value = sessionStorage.getItem('mm-notes') || ''; } catch (_) { /* storage blocked */ }
    notes.addEventListener('input', () => { try { sessionStorage.setItem('mm-notes', notes.value); } catch (_) { /* ignore */ } });

    /* ───────────── 4. Chat helpers ───────────── */
    function scrollLatest(instant = false) {
        const last = chatHistory.lastElementChild;
        if (last) last.scrollIntoView({ behavior: reduceMotion || instant ? 'auto' : 'smooth', block: 'center' });
    }

    function typeInto(el, text, speed = 14, seq = generationSeq) {
        return new Promise((resolve) => {
            if (seq !== generationSeq) {
                resolve(false);
                return;
            }
            el.textContent = '';
            const node = document.createTextNode('');
            const caret = document.createElement('span');
            caret.className = 'caret';
            el.append(node, caret);
            if (reduceMotion) {
                renderFormattedContent(el, text);
                resolve(seq === generationSeq);
                return;
            }
            let i = 0;
            let timerId = null;
            let cancelled = false;
            const finishCancel = () => {
                if (cancelled) return;
                cancelled = true;
                if (timerId) clearTimeout(timerId);
                caret.remove();
                resolve(false);
            };
            activeTypingCancel = finishCancel;

            const firstSegment = text.split('```')[0].trim();
            const textToType = firstSegment || text;
            (function tick() {
                if (cancelled || seq !== generationSeq) {
                    finishCancel();
                    return;
                }
                const step = textToType.length > 160 ? 2 : 1;
                node.data = textToType.slice(0, i += step);
                if (i < textToType.length) {
                    timerId = setTimeout(tick, speed);
                } else {
                    if (activeTypingCancel === finishCancel) activeTypingCancel = null;
                    caret.remove();
                    renderFormattedContent(el, text);
                    scrollLatest(true);
                    resolve(true);
                }
            })();
        });
    }

    const PROMPT_PRESETS = {
        default: `You are MockMate AI, a realistic, professional technical interviewer.
CRITICAL RULES:
1. Speak as the interviewer. Listen to what the candidate actually said and respond naturally.
2. If the candidate asks you a question (e.g. what is X, who created X, explain X), answer it accurately in 1 clear sentence before asking your follow-up interview question.
3. Keep spoken response strictly UNDER 45 WORDS, plain text only, no markdown symbols.
4. Professional tone, realistic pacing, never repeat questions.`,

        faang: `You are a Principal Engineering Bar Raiser at a top-tier FAANG company.
CRITICAL RULES:
1. Hold a very high technical bar. Challenge the candidate on scale, concurrency, edge cases, failure domains, and performance bottlenecks.
2. Demand quantitative metrics and precise architectural trade-offs.
3. If they ask a concept question, answer concisely with deep technical rigor before probing their implementation.
4. Keep output strictly UNDER 45 WORDS, plain text only.`,

        mentor: `You are a warm, supportive engineering mentor conducting a practice mock interview.
CRITICAL RULES:
1. Be encouraging, empathetic, and constructive while maintaining technical accuracy.
2. Provide gentle guiding nudges if the candidate seems stuck or hesitating.
3. If they ask any question, explain it clearly in simple terms before moving to the next question.
4. Keep output strictly UNDER 45 WORDS, conversational and plain text.`,

        architecture: `You are a Senior Distributed Systems Architect interviewing for a backend infrastructure role.
CRITICAL RULES:
1. Focus questions on distributed data, caching, database sharding, CAP theorem, idempotency, and message queues.
2. Test how the candidate handles sudden 100x traffic spikes and cascading network failures.
3. Keep output strictly UNDER 45 WORDS, plain text only.`,

        rapid: `You are conducting a fast-paced conceptual drill session.
CRITICAL RULES:
1. Ask sharp, direct, fundamental questions testing syntax, data structures, and algorithmic complexity.
2. Move quickly across different topics without lengthy preamble.
3. Keep output strictly UNDER 30 WORDS, punchy and direct.`
    };

    function updatePromptBtnBadge() {
        const custom = localStorage.getItem('mm_custom_prompt');
        const hasCustom = Boolean(custom && custom.trim() && custom.trim() !== PROMPT_PRESETS.default.trim());
        $$('.edit-prompt-inline-btn').forEach(btn => {
            btn.classList.toggle('has-custom', hasCustom);
            btn.title = hasCustom ? 'Custom Interviewer Prompt Active' : 'Customize AI prompt & rules';
        });
    }

    function openPromptModal() {
        const modal = $('#promptModal');
        const customPromptText = $('#customPromptText');
        const presetChips = $$('.preset-pill');
        const saved = localStorage.getItem('mm_custom_prompt') || PROMPT_PRESETS.default;
        if (customPromptText) customPromptText.value = saved;
        presetChips.forEach(chip => {
            const key = chip.dataset.preset;
            if (PROMPT_PRESETS[key] && PROMPT_PRESETS[key].trim() === saved.trim()) {
                chip.classList.add('active');
            } else {
                chip.classList.remove('active');
            }
        });
        if (modal) modal.classList.add('show');
    }
    window.openMockMatePromptModal = openPromptModal;

    function aiBubble(questionText, questionIndex) {
        const div = document.createElement('div');
        div.className = 'chat-bubble ai-bubble';
        div.dataset.questionIndex = String(questionIndex);
        div.dataset.rawText = questionText;
        div.innerHTML = `
            <div class="bubble-header">
                <span class="bubble-avatar">${mark(26)}</span>
                <span>MockMate AI</span>
                <span class="bubble-tag">Interviewer</span>
                <span class="question-audio-controls">
                    <button type="button" class="question-audio-btn question-listen" data-question-index="${questionIndex}" aria-label="Listen to current question" title="Listen to question"><i class="bi bi-volume-up-fill" aria-hidden="true"></i></button>
                    <button type="button" class="question-audio-btn question-stop" aria-label="Stop question speech" title="Stop speech" disabled><i class="bi bi-stop-fill" aria-hidden="true"></i></button>
                </span>
            </div>
            <div class="bubble-text"></div>
            <span class="question-tts-status" aria-live="polite"></span>
            <div class="msg-action-bar">
                <button type="button" class="msg-action-btn copy-msg-btn" title="Copy question">
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M4 1.5H3a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3.5a2 2 0 0 0-2-2h-1v1h1a1 1 0 0 1 1 1V14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1h1v-1z"/><path d="M9.5 1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5h3zm-3-1A1.5 1.5 0 0 0 5 1.5v1A1.5 1.5 0 0 0 6.5 4h3A1.5 1.5 0 0 0 11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3z"/></svg>
                    <span>Copy</span>
                </button>
                <button type="button" class="msg-action-btn edit-prompt-inline-btn" title="Customize AI prompt & rules">
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M12.146.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1 0 .708l-10 10a.5.5 0 0 1-.168.11l-5 2a.5.5 0 0 1-.65-.65l2-5a.5.5 0 0 1 .11-.168l10-10zM11.207 2.5 13.5 4.793 14.793 3.5 12.5 1.207 11.207 2.5zm1.586 3L10.5 3.207 4 9.707V10h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.5h.293l6.5-6.5zm-9.761 5.175-.106.106-1.528 3.821 3.821-1.528.106-.106A.5.5 0 0 1 5 12.5V12h-.5a.5.5 0 0 1-.5-.5V11h-.5a.5.5 0 0 1-.468-.325z"/></svg>
                    <span>Edit Prompt</span>
                </button>
            </div>`;

        chatHistory.appendChild(div);
        const listenButton = $('.question-listen', div);
        const stopButton = $('.question-stop', div);
        const status = $('.question-tts-status', div);
        listenButton.disabled = true;
        listenButton.addEventListener('click', () => speakQuestion(div.dataset.rawText || questionText, questionIndex, status, listenButton, stopButton));
        stopButton.addEventListener('click', () => {
            stopQuestionSpeech();
            status.textContent = '';
        });

        // Copy button
        const copyBtn = $('.copy-msg-btn', div);
        copyBtn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(div.dataset.rawText || questionText);
                copyBtn.classList.add('copied');
                copyBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M12.736 3.97a.75.75 0 0 1 1.048 1.06l-7 7a.75.75 0 0 1-1.06 0l-3.5-3.5a.75.75 0 0 1 1.06-1.06L6 10.19l6.236-6.22z"/></svg><span>Copied!</span>';
                setTimeout(() => {
                    copyBtn.classList.remove('copied');
                    copyBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M4 1.5H3a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3.5a2 2 0 0 0-2-2h-1v1h1a1 1 0 0 1 1 1V14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1h1v-1z"/><path d="M9.5 1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5h3zm-3-1A1.5 1.5 0 0 0 5 1.5v1A1.5 1.5 0 0 0 6.5 4h3A1.5 1.5 0 0 0 11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3z"/></svg><span>Copy</span>';
                }, 2000);
            } catch (e) {
                toast('Question copied');
            }
        });

        // Edit Prompt inline button
        const editPromptInline = $('.edit-prompt-inline-btn', div);
        editPromptInline.addEventListener('click', () => {
            openPromptModal();
        });

        return $('.bubble-text', div);
    }

    function userBubble(text, answerIdx) {
        const idx = answerIdx != null ? answerIdx : answers.length;
        const div = document.createElement('div');
        div.className = 'chat-bubble user-bubble';
        div.dataset.answerIndex = String(idx);
        div.dataset.rawText = text;
        div.innerHTML = `
            <div class="bubble-header"><span class="bubble-avatar you">You</span><span>Your answer</span></div>
            <div class="bubble-text"></div>
            <div class="msg-action-bar">
                <button type="button" class="msg-action-btn edit-msg-btn" title="Edit your answer">
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M12.146.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1 0 .708l-10 10a.5.5 0 0 1-.168.11l-5 2a.5.5 0 0 1-.65-.65l2-5a.5.5 0 0 1 .11-.168l10-10zM11.207 2.5 13.5 4.793 14.793 3.5 12.5 1.207 11.207 2.5zm1.586 3L10.5 3.207 4 9.707V10h.5a.5.5 0 0 1 .5.5v.5h.5a.5.5 0 0 1 .5.5v.5h.293l6.5-6.5zm-9.761 5.175-.106.106-1.528 3.821 3.821-1.528.106-.106A.5.5 0 0 1 5 12.5V12h-.5a.5.5 0 0 1-.5-.5V11h-.5a.5.5 0 0 1-.468-.325z"/></svg>
                    <span>Edit</span>
                </button>
                <button type="button" class="msg-action-btn copy-msg-btn" title="Copy answer text">
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M4 1.5H3a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3.5a2 2 0 0 0-2-2h-1v1h1a1 1 0 0 1 1 1V14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1h1v-1z"/><path d="M9.5 1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5h3zm-3-1A1.5 1.5 0 0 0 5 1.5v1A1.5 1.5 0 0 0 6.5 4h3A1.5 1.5 0 0 0 11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3z"/></svg>
                    <span>Copy</span>
                </button>
            </div>
            <div class="inline-edit-box" style="display:none;">
                <textarea class="inline-edit-textarea" rows="3"></textarea>
                <div class="inline-edit-actions">
                    <button type="button" class="inline-btn inline-btn-cancel">Cancel</button>
                    <button type="button" class="inline-btn inline-btn-save">Save & Resubmit</button>
                </div>
            </div>`;

        const bodyEl = $('.bubble-text', div);
        renderFormattedContent(bodyEl, text);

        // Copy handler
        const copyBtn = $('.copy-msg-btn', div);
        copyBtn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(div.dataset.rawText || text);
                copyBtn.classList.add('copied');
                copyBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M12.736 3.97a.75.75 0 0 1 1.048 1.06l-7 7a.75.75 0 0 1-1.06 0l-3.5-3.5a.75.75 0 0 1 1.06-1.06L6 10.19l6.236-6.22z"/></svg><span>Copied!</span>';
                setTimeout(() => {
                    copyBtn.classList.remove('copied');
                    copyBtn.innerHTML = '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M4 1.5H3a2 2 0 0 0-2 2V14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V3.5a2 2 0 0 0-2-2h-1v1h1a1 1 0 0 1 1 1V14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1h1v-1z"/><path d="M9.5 1a.5.5 0 0 1 .5.5v1a.5.5 0 0 1-.5.5h-3a.5.5 0 0 1-.5-.5v-1a.5.5 0 0 1 .5-.5h3zm-3-1A1.5 1.5 0 0 0 5 1.5v1A1.5 1.5 0 0 0 6.5 4h3A1.5 1.5 0 0 0 11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3z"/></svg><span>Copy</span>';
                }, 2000);
            } catch (e) {
                toast('Copied to clipboard');
            }
        });

        // Edit handler
        const editBtn = $('.edit-msg-btn', div);
        const editBox = $('.inline-edit-box', div);
        const textarea = $('.inline-edit-textarea', div);
        const actionBar = $('.msg-action-bar', div);
        const cancelBtn = $('.inline-btn-cancel', div);
        const saveBtn = $('.inline-btn-save', div);

        editBtn.addEventListener('click', () => {
            textarea.value = div.dataset.rawText || text;
            bodyEl.style.display = 'none';
            actionBar.style.display = 'none';
            editBox.style.display = 'block';
            textarea.focus();
        });

        cancelBtn.addEventListener('click', () => {
            editBox.style.display = 'none';
            bodyEl.style.display = 'block';
            actionBar.style.display = 'flex';
        });

        saveBtn.addEventListener('click', async () => {
            const newText = textarea.value.trim();
            if (!newText) {
                toast('Answer cannot be empty.');
                return;
            }

            // a) Immediately cancel/abort any ongoing AI generation, typing, and speech
            abortOngoingGeneration();
            const mySeq = generationSeq;
            const controller = new AbortController();
            activeAbortController = controller;

            div.dataset.rawText = newText;
            renderFormattedContent(bodyEl, newText);
            editBox.style.display = 'none';
            bodyEl.style.display = 'block';
            actionBar.style.display = 'flex';

            // b) Remove old AI response(s) and any subsequent messages after this edited bubble from UI
            while (div.nextElementSibling) {
                div.nextElementSibling.remove();
            }

            // Truncate chat state to match UI up to this edited message
            const rawIdx = Number(div.dataset.answerIndex);
            const isRealAnswer = !Number.isNaN(rawIdx) && rawIdx >= 0;
            let prevQ = currentQuestionText;
            let msgMode = currentMode;

            if (isRealAnswer) {
                if (answers[rawIdx]) {
                    answers.length = rawIdx + 1;
                    answers[rawIdx].a = newText;
                    prevQ = answers[rawIdx].q || prevQ;
                    msgMode = answers[rawIdx].mode || msgMode;
                } else {
                    let prevEl = div.previousElementSibling;
                    while (prevEl && !prevEl.classList.contains('ai-bubble')) {
                        prevEl = prevEl.previousElementSibling;
                    }
                    prevQ = prevEl?.dataset?.rawText || prevQ;
                    answers.push({ q: prevQ, a: newText, mode: msgMode });
                    div.dataset.answerIndex = String(answers.length - 1);
                }
                answered = answers.length;
                questionCount = answered;
                if (aiEngine && Array.isArray(aiEngine.history)) {
                    aiEngine.history.length = Math.min(rawIdx, aiEngine.history.length);
                }
            } else {
                let prevEl = div.previousElementSibling;
                while (prevEl && !prevEl.classList.contains('ai-bubble')) {
                    prevEl = prevEl.previousElementSibling;
                }
                prevQ = prevEl?.dataset?.rawText || currentQuestionText;

                const remainingRealAnswers = $$('.user-bubble', chatHistory).filter(b => Number(b.dataset.answerIndex) >= 0).length;
                answers.length = Math.min(remainingRealAnswers, answers.length);
                answered = answers.length;
                questionCount = Math.max(1, $$('.ai-bubble', chatHistory).length);
                if (aiEngine && Array.isArray(aiEngine.history)) {
                    const priorTurns = Math.max(0, $$('.user-bubble', chatHistory).length - 1);
                    aiEngine.history.length = Math.min(priorTurns, aiEngine.history.length);
                }
            }

            if (aiEngine && aiEngine.askedQuestions) {
                aiEngine.askedQuestions.clear();
                $$('.ai-bubble', chatHistory).forEach(b => {
                    const qTxt = b.dataset.rawText;
                    if (qTxt) aiEngine.askedQuestions.add(qTxt.trim().toLowerCase());
                });
            }

            if (isRealAnswer) {
                saveAnswerToSupabase({
                    questionIndex: Number(div.dataset.answerIndex) + 1,
                    q: prevQ,
                    a: newText,
                    mode: msgMode
                }).catch(() => {});
            }

            toast('Updated! Generating fresh response…', 2500);

            // c) Trigger a fresh AI response strictly for the edited message only
            busy = true;
            inputDock.classList.add('locked');
            submitLabel.textContent = 'Analyzing…';
            const typing = typingBubble();

            let refreshedQ = '';
            try {
                refreshedQ = await aiEngine.generateNextQuestion(prevQ, newText, cfg, {
                    mode: msgMode,
                    questionIndex: questionCount,
                    total: TOTAL,
                    signal: controller.signal
                });
            } catch (err) {
                if (err?.name === 'AbortError' || mySeq !== generationSeq) {
                    typing.remove();
                    return;
                }
                console.warn('[MockMate] Edit regeneration warning:', err);
                refreshedQ = aiEngine.generateLocalAdaptiveQuestion(prevQ, newText, cfg);
            }

            if (mySeq !== generationSeq) {
                typing.remove();
                return;
            }
            if (activeAbortController === controller) activeAbortController = null;

            stopQuestionSpeech();
            typing.remove();

            questionCount = Math.min(TOTAL, questionCount + 1);
            currentQuestionText = refreshedQ || aiEngine.generateLocalAdaptiveQuestion(prevQ, newText, cfg);
            updateProgress();

            const typedOk = await typeInto(aiBubble(currentQuestionText, questionCount), currentQuestionText, 14, mySeq);
            if (!typedOk || mySeq !== generationSeq) return;

            setTimeout(() => {
                if (mySeq === generationSeq) enableQuestionAudio(questionCount);
            }, reduceMotion ? 0 : 550);

            busy = false;
            inputDock.classList.remove('locked');
            submitLabel.textContent = LABELS[currentMode];
        });

        chatHistory.appendChild(div);
        scrollLatest();
        return div;
    }

    function typingBubble() {
        const div = document.createElement('div');
        div.className = 'chat-bubble ai-bubble';
        div.innerHTML = `<div class="bubble-header"><span class="bubble-avatar">${mark(26)}</span><span>MockMate AI</span></div><div class="typing"><span></span><span></span><span></span></div>`;
        chatHistory.appendChild(div);
        scrollLatest();
        return div;
    }

    function stopQuestionSpeech() {
        speechRequestId++;
        if (speechAudio) {
            speechAudio.pause();
            speechAudio.currentTime = 0;
            speechAudio = null;
        }
        if (speechAudioUrl) {
            URL.revokeObjectURL(speechAudioUrl);
            speechAudioUrl = null;
        }
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        $$('.question-listen').forEach(button => {
            button.disabled = Number(button.dataset.questionIndex) !== questionCount;
            button.removeAttribute('aria-busy');
        });
        $$('.question-stop').forEach(button => { button.disabled = true; });
        $$('.question-tts-status').forEach(status => { status.textContent = ''; });
    }

    function playBrowserSpeech(text, statusEl, stopButton, requestId) {
        if (!('speechSynthesis' in window) || !window.SpeechSynthesisUtterance) {
            statusEl.textContent = 'Speech playback is unavailable in this browser.';
            stopButton.disabled = true;
            return;
        }
        const utterance = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices();
        const englishVoice = voices.find(voice => /^en(-|_)/i.test(voice.lang) && /natural|neural|online/i.test(voice.name))
            || voices.find(voice => /^en(-|_)/i.test(voice.lang));
        if (englishVoice) utterance.voice = englishVoice;
        utterance.lang = englishVoice?.lang || 'en-US';
        utterance.rate = 0.96;
        utterance.onstart = () => { statusEl.textContent = 'Speaking with browser voice.'; };
        utterance.onend = () => {
            if (requestId !== speechRequestId) return;
            statusEl.textContent = '';
            stopButton.disabled = true;
        };
        utterance.onerror = () => {
            if (requestId !== speechRequestId) return;
            statusEl.textContent = 'Speech playback failed. You can continue the interview.';
            stopButton.disabled = true;
        };
        stopButton.disabled = false;
        window.speechSynthesis.speak(utterance);
    }

    async function speakQuestion(text, questionIndex, statusEl, listenButton, stopButton) {
        if (questionIndex !== questionCount) {
            toast('Listen is available for the current question only.');
            return;
        }
        stopQuestionSpeech();
        const requestId = speechRequestId;
        listenButton.disabled = true;
        listenButton.setAttribute('aria-busy', 'true');
        stopButton.disabled = false;
        statusEl.textContent = 'Speaking…';

        // Strip code blocks so voice only reads the spoken conversational text
        const cleanSpoken = text.replace(/```[\s\S]*?```/g, '').replace(/[*#_`]/g, '').trim();
        playBrowserSpeech(cleanSpoken || text, statusEl, stopButton, requestId);
        listenButton.disabled = false;
        listenButton.removeAttribute('aria-busy');
    }

    // First question
    const initialSeq = generationSeq;
    typeInto(aiBubble(currentQuestionText, 1), currentQuestionText, 16, initialSeq).then((ok) => {
        if (ok && initialSeq === generationSeq) {
            setTimeout(() => {
                if (initialSeq === generationSeq) enableQuestionAudio(1);
            }, reduceMotion ? 0 : 550);
        }
    });

    function enableQuestionAudio(questionIndex) {
        if (questionIndex !== questionCount) return;
        displayedQuestionIndex = questionIndex;
        $$('.question-listen').forEach(button => {
            button.disabled = Number(button.dataset.questionIndex) !== displayedQuestionIndex;
        });
    }

    /* ───────────── 5. Mode tabs (sliding indicator) ───────────── */
    const modeTabs = $('#modeTabs');
    function moveIndicator() {
        const active = $('.mode-tab.active', modeTabs);
        if (!active) return;
        modeTabs.style.setProperty('--ix', active.offsetLeft + 'px');
        modeTabs.style.setProperty('--iw', active.offsetWidth + 'px');
    }
    moveIndicator();
    addEventListener('resize', moveIndicator);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveIndicator);

    const HINTS = { text: 'Tip: Structure with STAR · Paste code anytime', voice: 'Speak naturally — edit the text before sending' };
    const LABELS = { text: 'Submit Answer', voice: 'Submit Answer' };

    tabs.forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.mode)));

    function setMode(mode) {
        if (mode === currentMode) return;
        if (currentMode === 'voice') stopVoice();
        currentMode = mode;
        tabs.forEach((t) => t.classList.toggle('active', t.dataset.mode === mode));
        moveIndicator();
        $$('.mode-view').forEach((v) => v.classList.toggle('active', v.dataset.view === mode));
        $('#dockHint').textContent = HINTS[mode] || HINTS.text;
        submitLabel.textContent = LABELS[mode] || LABELS.text;
        $('#dockKbd').style.visibility = mode === 'text' ? 'visible' : 'hidden';
        if (mode === 'voice') { sizeWave(); startWaveLoop(); }
    }

    /* ───────────── 6. Text input extras ───────────── */
    textInput.addEventListener('input', () => {
        $('#charCount').textContent = textInput.value.length;
        updateStarRadar(textInput.value);
    });
    textInput.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submitAnswer(); });
    $$('.star-chips button').forEach((b) => b.addEventListener('click', () => {
        const add = (textInput.value && !textInput.value.endsWith('\n') ? '\n' : '') + b.dataset.star;
        textInput.value += add;
        textInput.focus();
        textInput.dispatchEvent(new Event('input'));
    }));

    /* ───────────── 7. Voice: live waveform + speech-to-text ───────────── */
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const micBtn = $('#micBtn');
    const transcript = $('#transcript');
    const wave = $('#wave');
    const wctx = wave.getContext('2d');
    let recording = false, recog = null, stream = null, audioCtx = null, analyser = null, freq = null;
    let waveRaf = null, voiceTimer = null, voiceSecs = 0, finalText = '';

    function sizeWave() {
        const r = wave.getBoundingClientRect();
        if (!r.width) return;
        const d = devicePixelRatio || 1;
        wave.width = r.width * d; wave.height = r.height * d;
        wctx.setTransform(d, 0, 0, d, 0, 0);
    }
    addEventListener('resize', sizeWave);

    function drawWave(t) {
        const w = wave.clientWidth, h = wave.clientHeight;
        if (!w) { waveRaf = requestAnimationFrame(drawWave); return; }
        wctx.clearRect(0, 0, w, h);
        const gap = 4, bw = 4, n = Math.floor(w / (bw + gap));
        const grad = wctx.createLinearGradient(0, 0, w, 0);
        grad.addColorStop(0, '#0A6B56'); grad.addColorStop(0.5, '#34D399'); grad.addColorStop(1, '#0E9F7E');
        wctx.fillStyle = grad;
        if (analyser) analyser.getByteFrequencyData(freq);
        for (let i = 0; i < n; i++) {
            let v;
            if (analyser) {
                const mirror = Math.abs(i - n / 2) / (n / 2); // loudest in the middle
                v = freq[Math.floor(mirror * freq.length * 0.7)] / 255;
            } else {
                v = 0.07 + 0.05 * Math.sin(t / 700 + i * 0.45) + 0.03 * Math.sin(t / 330 + i * 0.9);
            }
            const bh = Math.max(4, v * h * 0.92);
            const x = i * (bw + gap) + (w - n * (bw + gap)) / 2 + gap / 2;
            wctx.beginPath();
            wctx.roundRect ? wctx.roundRect(x, (h - bh) / 2, bw, bh, 2) : wctx.rect(x, (h - bh) / 2, bw, bh);
            wctx.fill();
        }
        waveRaf = requestAnimationFrame(drawWave);
    }
    function startWaveLoop() { if (!waveRaf) waveRaf = requestAnimationFrame(drawWave); }
    function stopWaveLoop() { cancelAnimationFrame(waveRaf); waveRaf = null; }

    function renderTranscript(interim) {
        transcript.textContent = '';
        if (finalText) transcript.append(document.createTextNode(finalText));
        if (interim) {
            const s = document.createElement('span');
            s.className = 'interim'; s.textContent = interim;
            transcript.append(s);
        }
        transcript.scrollTop = transcript.scrollHeight;
        updateStarRadar(transcript.textContent);
    }

    async function startVoice() {
        $('#voiceNote').textContent = '';
        finalText = transcript.textContent.trim() ? transcript.textContent.trim() + ' ' : '';
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const src = audioCtx.createMediaStreamSource(stream);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 128; analyser.smoothingTimeConstant = 0.75;
            freq = new Uint8Array(analyser.frequencyBinCount);
            src.connect(analyser);
        } catch (_) {
            $('#voiceNote').textContent = 'Microphone access was blocked. Allow it in your browser, or type your answer instead.';
            return;
        }
        if (SR) {
            recog = new SR();
            recog.continuous = true; recog.interimResults = true;
            recog.lang = navigator.language || 'en-US';
            recog.onresult = (e) => {
                let interim = '';
                for (let i = e.resultIndex; i < e.results.length; i++) {
                    const txt = e.results[i][0].transcript;
                    if (e.results[i].isFinal) finalText += txt.trim() + ' '; else interim += txt;
                }
                renderTranscript(interim);
            };
            recog.onerror = (e) => {
                if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
                    $('#voiceNote').textContent = 'Speech recognition was blocked. Allow the microphone and try again.';
                    stopVoice();
                }
            };
            recog.onend = () => { if (recording) { try { recog.start(); } catch (_) { /* already started */ } } };
            try { recog.start(); } catch (_) { /* ignore */ }
        } else {
            $('#voiceNote').textContent = 'Live transcription needs Chrome or Edge. Your mic level still shows — type your answer instead.';
        }
        recording = true;
        micBtn.classList.add('recording');
        $('#voiceStatus').textContent = 'Listening…';
        voiceSecs = 0; $('#voiceTime').textContent = '00:00';
        voiceTimer = setInterval(() => {
            voiceSecs++;
            $('#voiceTime').textContent = `${String(Math.floor(voiceSecs / 60)).padStart(2, '0')}:${String(voiceSecs % 60).padStart(2, '0')}`;
        }, 1000);
    }

    function stopVoice() {
        if (!recording && !stream) return;
        recording = false;
        clearInterval(voiceTimer);
        if (recog) { recog.onend = null; try { recog.stop(); } catch (_) { /* ignore */ } recog = null; }
        if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
        if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
        analyser = null;
        micBtn.classList.remove('recording');
        renderTranscript('');
        $('#voiceStatus').textContent = transcript.textContent.trim() ? 'Captured — edit if needed, then submit' : 'Tap the mic and start speaking';
    }

    micBtn.addEventListener('click', () => (recording ? stopVoice() : startVoice()));
    $('#clearVoice').addEventListener('click', () => { finalText = ''; transcript.textContent = ''; $('#voiceNote').textContent = ''; });

    /* ───────────── 8. In-Chat Code Cards & Intelligence ───────────── */
    function estimateComplexity(code) {
        let time = 'O(1)', space = 'O(1)';
        const clean = code.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
        
        // Nested loop check
        const nestedLoops = /(?:for|while)\s*\([^)]*\)\s*\{[^}]*(?:for|while)\s*\(|(?:for|while)\s+[a-zA-Z_]\w*\s+in[\s\S]*?(?:for|while)\s+[a-zA-Z_]\w*\s+in/m;
        const singleLoop = /\b(for|while)\b/;
        const sortCheck = /\b(sort|sorted)\b/;
        const mapCheck = /\b(Map|Set|dict|set|defaultdict|hash|Object\.keys|Object\.values)\b|(?:\bnew\s+Map|\bnew\s+Set|\{\s*[a-zA-Z0-9_'"]+\s*:)/;
        const recursionCheck = /\b(solve|recurse|dfs|bfs|helper)\s*\([^)]*\)/;

        if (nestedLoops.test(clean)) {
            time = 'O(n²)';
        } else if (sortCheck.test(clean)) {
            time = 'O(n log n)';
        } else if (singleLoop.test(clean)) {
            time = 'O(n)';
        } else if (recursionCheck.test(clean)) {
            time = 'O(2ⁿ) or O(log n)';
        }

        if (mapCheck.test(clean) || (singleLoop.test(clean) && /(?:push|append|add|\[\])\b/.test(clean))) {
            space = 'O(n)';
        }
        return { time, space };
    }

    function detectCodeLanguage(code) {
        if (/\b(def|elif|import\s+[a-z_]+|print\(|self\.)\b/.test(code)) return 'python';
        if (/\b(const|let|var|console\.log|function|=>)\b/.test(code)) return 'javascript';
        if (/\b(interface|type\s+[A-Z]|:\s*(string|number|boolean))\b/.test(code)) return 'typescript';
        if (/\b(public\s+class|System\.out\.println|String\[\])\b/.test(code)) return 'java';
        if (/\b(#include|std::|cout|cin)\b/.test(code)) return 'cpp';
        if (/\b(package\s+main|func\s+[A-Z]|fmt\.Print)\b/.test(code)) return 'go';
        if (/\b(fn\s+main|let\s+mut|println!)\b/.test(code)) return 'rust';
        if (/\b(SELECT|INSERT|UPDATE|DELETE|FROM|WHERE)\b/i.test(code)) return 'sql';
        return 'code';
    }

    function createCodeCard(lang, codeText) {
        const detectedLang = (lang && lang.trim()) ? lang.trim().toLowerCase() : detectCodeLanguage(codeText);
        const { time, space } = estimateComplexity(codeText);

        const card = document.createElement('div');
        card.className = 'in-chat-code-card';

        const header = document.createElement('div');
        header.className = 'code-card-header';

        const badges = document.createElement('div');
        badges.className = 'code-card-badges';

        const langPill = document.createElement('span');
        langPill.className = 'code-lang-pill';
        langPill.textContent = detectedLang.toUpperCase();
        badges.appendChild(langPill);

        const timePill = document.createElement('span');
        timePill.className = 'complexity-pill';
        timePill.textContent = `Time: ${time}`;
        badges.appendChild(timePill);

        const spacePill = document.createElement('span');
        spacePill.className = 'complexity-pill';
        spacePill.textContent = `Space: ${space}`;
        badges.appendChild(spacePill);

        const copyBtn = document.createElement('button');
        copyBtn.className = 'copy-code-btn';
        copyBtn.type = 'button';
        copyBtn.innerHTML = `
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M11 2H4a2 2 0 0 0-2 2v7h2V4h7V2zm2 3H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 9H6V7h7v7z" fill="currentColor"/></svg>
            <span>Copy Code</span>
        `;
        copyBtn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(codeText);
                copyBtn.classList.add('copied');
                $('span', copyBtn).textContent = 'Copied!';
                setTimeout(() => {
                    copyBtn.classList.remove('copied');
                    $('span', copyBtn).textContent = 'Copy Code';
                }, 2000);
            } catch (_) {
                $('span', copyBtn).textContent = 'Failed';
            }
        });

        header.appendChild(badges);
        header.appendChild(copyBtn);

        const body = document.createElement('div');
        body.className = 'code-card-body';
        const pre = document.createElement('pre');
        const codeEl = document.createElement('code');
        codeEl.textContent = codeText;
        pre.appendChild(codeEl);
        body.appendChild(pre);

        card.appendChild(header);
        card.appendChild(body);
        return card;
    }

    function renderFormattedContent(container, rawText) {
        container.innerHTML = '';
        if (!rawText) return;

        // Check for fenced code blocks ```lang\ncode\n```
        const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
        let lastIdx = 0;
        let match;
        let foundFence = false;

        while ((match = fenceRegex.exec(rawText)) !== null) {
            foundFence = true;
            const textBefore = rawText.slice(lastIdx, match.index);
            if (textBefore.trim()) {
                const p = document.createElement('p');
                p.textContent = textBefore.trim();
                p.style.whiteSpace = 'pre-wrap';
                container.appendChild(p);
            }
            const lang = match[1] || '';
            const code = match[2] ? match[2].trim() : '';
            if (code) {
                container.appendChild(createCodeCard(lang, code));
            }
            lastIdx = match.index + match[0].length;
        }

        if (foundFence) {
            const remaining = rawText.slice(lastIdx);
            if (remaining.trim()) {
                const p = document.createElement('p');
                p.textContent = remaining.trim();
                p.style.whiteSpace = 'pre-wrap';
                container.appendChild(p);
            }
            return;
        }

        // Check if rawText is entirely or largely unformatted code
        const isCodeHeuristic = /^\s*(def|class|function|const|let|var|import|export|public|#include|package)\b/m.test(rawText) &&
                                /[;{}]\s*$/m.test(rawText) && rawText.includes('\n');

        if (isCodeHeuristic) {
            container.appendChild(createCodeCard('', rawText.trim()));
            return;
        }

        // Standard conversational prose
        const p = document.createElement('p');
        p.textContent = rawText;
        p.style.whiteSpace = 'pre-wrap';
        container.appendChild(p);
    }

    /* ───────────── STAR Radar Indicator ───────────── */
    function updateStarRadar(text) {
        const sEl = $('#badgeS'), tEl = $('#badgeT'), aEl = $('#badgeA'), rEl = $('#badgeR');
        if (!sEl || !tEl || !aEl || !rEl) return;
        const lower = (text || '').toLowerCase();

        const hasS = /\b(when|situation|project|company|context|while working|during|faced|working on|back in|team was|at my previous)\b/i.test(lower);
        const hasT = /\b(task|goal|objective|responsible|assigned|needed to|had to|duty|target|mission|challenge|problem)\b/i.test(lower);
        const hasA = /\b(i |action|implemented|built|developed|designed|created|optimized|refactored|led|executed|wrote|fixed|decided|analyzed|investigated|migrated)\b/i.test(lower);
        const hasR = /\b(result|outcome|impact|increased|reduced|improved|decreased|saved|delivered|achieved|successful|%|percent|boosted|finally|metric)\b/i.test(lower);

        sEl.classList.toggle('active', hasS);
        tEl.classList.toggle('active', hasT);
        aEl.classList.toggle('active', hasA);
        rEl.classList.toggle('active', hasR);
    }

    /* ───────────── Lifeline: Get Hint Button ───────────── */
    const hintBtn = $('#hintBtn');
    if (hintBtn) {
        hintBtn.addEventListener('click', async () => {
            if (busy || !currentQuestionText) return;
            abortOngoingGeneration();
            const mySeq = generationSeq;
            const controller = new AbortController();
            activeAbortController = controller;

            busy = true;
            inputDock.classList.add('locked');
            toast('Asking interviewer for a subtle hint…');

            // Add candidate hint inquiry into chat (answerIdx = -1 marks non-scored hint turn)
            userBubble('💡 Interviewer, could you give me a subtle hint or clarifying nudge on this question?', -1);

            const typing = typingBubble();
            try {
                const hintResponse = await aiEngine.generateNextQuestion(
                    currentQuestionText,
                    'Interviewer, could you please give me a subtle hint or clarifying nudge to unblock me without giving away the full solution?',
                    cfg,
                    { mode: 'text', questionIndex: questionCount, total: TOTAL, signal: controller.signal }
                );
                if (mySeq !== generationSeq) { typing.remove(); return; }
                if (activeAbortController === controller) activeAbortController = null;
                typing.remove();
                questionCount++;
                const bubble = aiBubble(hintResponse, questionCount);
                const typedOk = await typeInto(bubble, hintResponse, 12, mySeq);
                if (typedOk && mySeq === generationSeq) {
                    setTimeout(() => {
                        if (mySeq === generationSeq) enableQuestionAudio(questionCount);
                    }, reduceMotion ? 0 : 500);
                }
            } catch (err) {
                if (err?.name === 'AbortError' || mySeq !== generationSeq) {
                    typing.remove();
                    return;
                }
                console.warn('[MockMate] Hint generation failed:', err);
                if (activeAbortController === controller) activeAbortController = null;
                typing.remove();
                const fallbackHint = 'Consider breaking the problem down into inputs, edge cases, and the primary bottleneck. What data structure gives you O(1) lookups here?';
                const bubble = aiBubble(fallbackHint, questionCount);
                await typeInto(bubble, fallbackHint, 12, mySeq);
            } finally {
                if (mySeq === generationSeq) {
                    busy = false;
                    inputDock.classList.remove('locked');
                }
            }
        });
    }

    /* ───────────── Offline Toggle & Mode Badge ───────────── */
    const offlineToggle = $('#offlineToggle');
    if (offlineToggle) {
        function updateOfflineUI(isOff) {
            offlineToggle.classList.toggle('is-offline', isOff);
            offlineToggle.setAttribute('aria-checked', isOff ? 'true' : 'false');
            offlineToggle.title = isOff 
                ? 'Active: Local Offline Mode (Click to switch to Cloud Mode)'
                : 'Active: Cloud Mode (Click to switch to Local Offline Mode)';
            const label = offlineToggle.querySelector('.status-text') || offlineToggle.querySelector('#offlineLabel');
            if (label) label.textContent = isOff ? 'Local Offline Mode' : 'Cloud Mode';
            window.MOCKMATE_FORCE_OFFLINE = isOff;
        }

        // Initialize state from localStorage (default OFF)
        const initialOffline = localStorage.getItem('mm_offline_mode') === 'true';
        updateOfflineUI(initialOffline);

        async function syncWithBackend() {
            try {
                const res = await fetch('/api/health');
                if (res.ok) {
                    const data = await res.json();
                    if (data.offline_mode === true && !localStorage.getItem('mm_offline_mode')) {
                        localStorage.setItem('mm_offline_mode', 'true');
                        updateOfflineUI(true);
                    }
                }
            } catch (err) {
                console.warn('[MockMate] FastAPI health check: server unreachable or standalone browser mode.');
            }
        }
        syncWithBackend();

        offlineToggle.addEventListener('click', async () => {
            const current = localStorage.getItem('mm_offline_mode') === 'true';
            const nextMode = !current;
            localStorage.setItem('mm_offline_mode', nextMode ? 'true' : 'false');
            updateOfflineUI(nextMode);

            try {
                const res = await fetch('/api/toggle-offline', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Offline-Mode': nextMode ? 'true' : 'false'
                    },
                    body: JSON.stringify({ offline: nextMode })
                });
                if (res.ok) {
                    const data = await res.json();
                    updateOfflineUI(data.offline_mode === true);
                }
            } catch (_) {
                // If local server is not running, still keep frontend setting intact without crashing
            }

            toast(nextMode 
                ? '⚡ Switched to Local Offline Mode (FastAPI + Ollama).' 
                : '☁️ Switched to Cloud Mode (Groq / Gemini).');
        });
    }

    /* ───────────── 9. Submit → next question ───────────── */
    submitBtn.addEventListener('click', submitAnswer);

    async function saveAnswerToSupabase(answer) {
        const isOfflineMode = (localStorage.getItem('mm_offline_mode') === 'true') || !navigator.onLine;
        if (isOfflineMode) {
            console.log('[MockMate] Offline Mode active — answer cached in local memory, skipping remote database.');
            return;
        }

        const client = await waitForSupabaseClient();
        if (!client || !window.isSupabaseConfigured()) {
            console.log('[MockMate] No Supabase — answer saved locally only.');
            return;
        }

        const savedText = answer.mode === 'code' ? (answer.code || answer.a) : answer.a;

        // 1. Ensure the parent interview_sessions record exists before inserting answer!
        const { data: existingSess } = await client
            .from('interview_sessions')
            .select('id, created_at')
            .eq('id', cfg.sessionId)
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .maybeSingle();

        if (!existingSess) {
            console.log('[MockMate] Parent session missing before answer insert. Creating now:', cfg.sessionId);
            await client.from('interview_sessions').insert({
                id: cfg.sessionId,
                user_id: sessionUser?.id || null,
                role: cfg.role,
                level: cfg.level || null,
                type: cfg.type || null,
                persona: cfg.persona || null,
                session_length: cfg.sessionLength || 30,
                focus_areas: cfg.focus || [],
                total: TOTAL,
                duration_sec: sec || 0
            });
        }

        // 2. Check if answer already exists
        const { data: existing } = await client
            .from('session_answers')
            .select('id, q, a, created_at')
            .eq('session_id', cfg.sessionId)
            .eq('question_index', answer.questionIndex)
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .maybeSingle();

        if (existing) {
            const { error: updErr } = await client.from('session_answers').update({
                q: answer.q,
                a: savedText || '',
                mode: answer.mode
            }).eq('id', existing.id);
            if (updErr) console.warn('[MockMate] Answer update error:', updErr.message);
        } else {
            const { error: insErr } = await client.from('session_answers').insert({
                session_id: cfg.sessionId,
                question_index: answer.questionIndex,
                q: answer.q,
                a: savedText || '',
                mode: answer.mode
            });
            if (insErr) {
                console.error('[MockMate] Answer insert error:', insErr.message);
                throw insErr;
            } else {
                console.log('[MockMate] Answer saved to Supabase (Q' + answer.questionIndex + ')');
            }
        }
    }

    async function submitAnswer() {
        if (busy) return;
        let text = '';
        if (currentMode === 'voice') { stopVoice(); text = transcript.textContent.trim(); }
        else text = textInput.value.trim();

        if (!text) {
            toast(currentMode === 'voice' ? 'Say something first, then submit.' : 'Write your answer first, then submit.');
            inputDock.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 320 });
            return;
        }

        abortOngoingGeneration();
        const mySeq = generationSeq;
        const controller = new AbortController();
        activeAbortController = controller;

        busy = true;
        inputDock.classList.add('locked');
        submitLabel.textContent = 'Analyzing…';
        textInput.value = ''; $('#charCount').textContent = '0';
        finalText = ''; transcript.textContent = '';

        const answerIdx = answers.length;
        const answerRecord = {
            questionIndex: questionCount,
            q: currentQuestionText,
            a: text,
            mode: currentMode,
            bubble: userBubble(text, answerIdx)
        };
        answers.push({ q: answerRecord.q, a: answerRecord.a, mode: answerRecord.mode });
        if (answerRecord.mode === 'voice') voiceUsed = true;
        answered = answers.length;

        const typing = typingBubble();
        try {
            await saveAnswerToSupabase(answerRecord);
        } catch (error) {
            if (mySeq !== generationSeq) return;
            // Log but don't block — answer is still kept in memory
            console.warn('[MockMate] Answer save warning:', error.message);
            setPersistenceStatus('Answer saved locally (cloud sync failed).', false);
            setTimeout(() => setPersistenceStatus(''), 3000);
        }
        if (mySeq !== generationSeq) return;
        setPersistenceStatus('');

        if (answered >= TOTAL) {
            typing.remove();
            if (activeAbortController === controller) activeAbortController = null;
            finishInterview();
            return;
        }

        // Generate dynamic AI response & next question
        let nextQuestion = '';
        try {
            nextQuestion = await aiEngine.generateNextQuestion(answerRecord.q, answerRecord.a, cfg, {
                mode: answerRecord.mode,
                questionIndex: questionCount,
                total: TOTAL,
                signal: controller.signal
            });
        } catch (err) {
            if (err?.name === 'AbortError' || mySeq !== generationSeq) {
                typing.remove();
                return;
            }
            console.warn('[MockMate] AI engine generation error:', err);
            nextQuestion = aiEngine.generateLocalAdaptiveQuestion(answerRecord.q, answerRecord.a, cfg);
        }

        if (mySeq !== generationSeq) {
            typing.remove();
            return;
        }
        if (activeAbortController === controller) activeAbortController = null;

        stopQuestionSpeech();
        typing.remove();

        questionCount++;
        currentQuestionText = nextQuestion || aiEngine.generateLocalAdaptiveQuestion(answerRecord.q, answerRecord.a, cfg);
        updateProgress();
        const typedOk = await typeInto(aiBubble(currentQuestionText, questionCount), currentQuestionText, 14, mySeq);
        if (!typedOk || mySeq !== generationSeq) return;
        setTimeout(() => {
            if (mySeq === generationSeq) enableQuestionAudio(questionCount);
        }, reduceMotion ? 0 : 550);

        textInput.value = ''; $('#charCount').textContent = '0';
        finalText = ''; transcript.textContent = '';
        updateStarRadar('');
        busy = false;
        inputDock.classList.remove('locked');
        submitLabel.textContent = LABELS[currentMode];
    }

    function finishInterview() {
        busy = false;
        inputDock.classList.remove('locked');
        submitLabel.textContent = LABELS[currentMode];
        openModal({ title: 'Interview complete', text: `You answered all ${TOTAL} questions in ${$('#sessionTimer').textContent}. Your evaluation report is ready.`, confirm: 'Get my feedback', cancel: 'Review answers' });
    }

    /* ───────────── 10. Modal ───────────── */
    const exitModal = $('#exitModal');
    function openModal(o) {
        $('#modalTitle').textContent = o.title || 'End interview now?';
        $('#modalText').innerHTML = o.text ? esc(o.text) : `You have answered <b>${answered}</b> of ${TOTAL} questions. If you end now, you'll still receive a full evaluation report.`;
        $('#confirmExit').textContent = o.confirm || 'End & get feedback';
        $('#cancelExit').textContent = o.cancel || 'Keep going';
        exitModal.classList.add('show');
    }
    $('#exitBtn').addEventListener('click', () => openModal({}));
    $('#cancelExit').addEventListener('click', () => exitModal.classList.remove('show'));
    exitModal.addEventListener('click', (e) => { if (e.target === exitModal) exitModal.classList.remove('show'); });

    /* ───────────── 10.5 Prompt Customizer Modal Wiring ───────────── */
    const promptModal = $('#promptModal');
    const customPromptText = $('#customPromptText');
    const savePromptBtn = $('#savePromptBtn');
    const resetPromptBtn = $('#resetPromptBtn');
    const cancelPromptBtn = $('#cancelPromptBtn');
    const closePromptX = $('#closePromptX');
    const presetChips = $$('.preset-pill');

    function closePromptModal() {
        if (promptModal) promptModal.classList.remove('show');
    }
    if (closePromptX) {
        closePromptX.addEventListener('click', closePromptModal);
    }
    if (cancelPromptBtn) {
        cancelPromptBtn.addEventListener('click', closePromptModal);
    }
    if (promptModal) {
        promptModal.addEventListener('click', (e) => {
            if (e.target === promptModal) closePromptModal();
        });
    }

    presetChips.forEach(chip => {
        chip.addEventListener('click', () => {
            presetChips.forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            const key = chip.dataset.preset;
            if (PROMPT_PRESETS[key] && customPromptText) {
                customPromptText.value = PROMPT_PRESETS[key];
            }
        });
    });

    if (resetPromptBtn) {
        resetPromptBtn.addEventListener('click', () => {
            if (customPromptText) customPromptText.value = PROMPT_PRESETS.default;
            localStorage.removeItem('mm_custom_prompt');
            presetChips.forEach(c => c.classList.toggle('active', c.dataset.preset === 'default'));
            updatePromptBtnBadge();
            toast('Reset interviewer prompt to default.');
        });
    }

    if (savePromptBtn) {
        savePromptBtn.addEventListener('click', () => {
            const val = customPromptText ? customPromptText.value.trim() : '';
            if (!val || val === PROMPT_PRESETS.default.trim()) {
                localStorage.removeItem('mm_custom_prompt');
            } else {
                localStorage.setItem('mm_custom_prompt', val);
            }
            updatePromptBtnBadge();
            closePromptModal();
            toast('Custom interviewer prompt applied for this session!');
        });
    }

    // Initialize prompt badge on page load
    updatePromptBtnBadge();
    async function syncSessionToSupabase(rec) {
        const client = window.mockmateSupabase;
        if (!client || !window.isSupabaseConfigured()) {
            console.log('[MockMate] No Supabase client — skipping final session sync.');
            return;
        }

        const notesEl = $('#notesArea');
        const sessionPayload = {
            role: rec.role,
            level: rec.level || null,
            type: rec.type || null,
            persona: rec.persona || null,
            session_length: rec.sessionLength || cfg.sessionLength || 30,
            focus_areas: rec.focusAreas || cfg.focus || [],
            job_description: sessionStorage.getItem('mm-job-description') || null,
            resume_url: rec.resumeUrl || cfg.resumeUrl || null,
            notes: notesEl ? notesEl.value : null,
            voice: rec.voice,
            duration_sec: rec.durationSec,
            total: rec.total,
            retry_of: rec.retryOf
        };

        if (sessionUser) {
            // Authenticated — update by id + user_id
            const { data: { session }, error: authError } = await client.auth.getSession();
            if (!authError && session && session.user && session.user.id === sessionUser.id) {
                const { error } = await client
                    .from('interview_sessions')
                    .update(sessionPayload)
                    .eq('id', rec.id)
                    .eq('user_id', session.user.id);
                if (error) console.warn('[MockMate] Session update warning:', error.message);
                else console.log('[MockMate] Session updated in Supabase:', rec.id);
                return;
            }
        }

        // Anon session — update by id only (user_id is null)
        const { error } = await client
            .from('interview_sessions')
            .update(sessionPayload)
            .eq('id', rec.id);
        if (error) console.warn('[MockMate] Anon session update warning:', error.message);
        else console.log('[MockMate] Anon session updated in Supabase:', rec.id);

        // Bulk upsert all session answers to ensure complete feedback persistence
        if (Array.isArray(rec.answers) && rec.answers.length > 0 && navigator.onLine) {
            try {
                const answerPayloads = rec.answers.map((ans, idx) => ({
                    session_id: rec.id,
                    question_index: idx + 1,
                    q: ans.q || `Question ${idx + 1}`,
                    a: ans.a || '',
                    mode: ans.mode || 'text'
                }));
                const { error: ansErr } = await client
                    .from('session_answers')
                    .upsert(answerPayloads, { onConflict: 'session_id,question_index' });
                if (!ansErr) console.log('[MockMate] Synced all answers to session_answers:', answerPayloads.length);
            } catch (e) {
                console.warn('[MockMate] Answer bulk sync note:', e.message);
            }
        }
    }

    async function saveSession() {
        const id = cfg.sessionId || ('s' + Date.now().toString(36));
        const rec = {
            id,
            createdAt: Date.now(),
            role: cfg.role,
            level: cfg.level,
            type: cfg.type,
            persona: cfg.persona,
            sessionLength: cfg.sessionLength,
            focusAreas: cfg.focus,
            resumeUrl: cfg.resumeUrl,
            voice: voiceUsed,
            durationSec: sec,
            total: TOTAL,
            retryOf: retry ? retryFrom : null,
            answers
        };
        await syncSessionToSupabase(rec);
        try {
            const list = JSON.parse(localStorage.getItem('mm-sessions') || '[]');
            const existingIdx = list.findIndex(x => x.id === id);
            if (existingIdx >= 0) {
                list[existingIdx] = rec;
            } else {
                list.unshift(rec);
            }
            // Client-side deterministic sort: newest first, tie-break by ID
            list.sort((a, b) => {
                const tA = new Date(a.createdAt || 0).getTime();
                const tB = new Date(b.createdAt || 0).getTime();
                if (tB !== tA) return tB - tA;
                return String(a.id || '').localeCompare(String(b.id || ''));
            });
            localStorage.setItem('mm-sessions', JSON.stringify(list.slice(0, 50)));
        } catch (_) { /* storage blocked — report falls back to a sample */ }
        return id;
    }
    $('#confirmExit').addEventListener('click', async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        button.textContent = 'Saving your report…';
        try {
            const id = await saveSession();
            const dest = `feedback.html?session=${encodeURIComponent(id)}${retry ? '&view=mini' : ''}`;
            setTimeout(() => { location.href = dest; }, 400);
        } catch (error) {
            console.error('[MockMate] saveSession error:', error);
            // Even if Supabase sync failed, still navigate to feedback using local data
            const id = cfg.sessionId || ('s' + Date.now().toString(36));
            try {
                const list = JSON.parse(localStorage.getItem('mm-sessions') || '[]');
                const rec = {
                    id, createdAt: Date.now(), role: cfg.role, level: cfg.level,
                    type: cfg.type, persona: cfg.persona, sessionLength: cfg.sessionLength,
                    focusAreas: cfg.focus, resumeUrl: cfg.resumeUrl, voice: voiceUsed,
                    durationSec: sec, total: TOTAL, retryOf: retry ? retryFrom : null, answers
                };
                const existingIdx = list.findIndex(x => x.id === id);
                if (existingIdx >= 0) list[existingIdx] = rec; else list.unshift(rec);
                localStorage.setItem('mm-sessions', JSON.stringify(list.slice(0, 50)));
            } catch (_) { /* storage blocked */ }
            const dest = `feedback.html?session=${encodeURIComponent(id)}${retry ? '&view=mini' : ''}`;
            toast('Saved locally — taking you to feedback.', 3000);
            setTimeout(() => { location.href = dest; }, 1000);
        }
    });

    window.addEventListener('pagehide', stopQuestionSpeech);
    void initializeInterviewSession();
});
