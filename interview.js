/* ══════════════════════════════════════════════════════════════
   MockMate AI — Interview engine
   • Interview loop (reads role/level/type/persona/focus from setup.html)
   • Retry mode (?retry=1&count=1|2&from=ID&weak=structure): a short round of NEW
     similar questions, then the mini feedback view
   • Saves every finished session to localStorage 'mm-sessions' → feedback.html
   • Voice: real mic level waveform + live speech-to-text (Chrome/Edge)
   • Code: CodeMirror editor, real execution in the browser
       JavaScript · TypeScript · Python  → run + test cases, no server
       Java · C++                        → editor only unless RUNNER_URL is set
   ══════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
    'use strict';

    // Optional: a Piston-compatible endpoint (https://github.com/engineer-man/piston)
    // that lets Java / C++ actually run. Leave '' to keep them editor-only.
    const RUNNER_URL = '';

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
    const retryFrom = P.get('from') || null;
    const retryWeak = ['communication', 'structure', 'technical', 'confidence'].includes(P.get('weak')) ? P.get('weak') : 'structure';
    const TOTAL = retry ? Math.min(2, Math.max(1, parseInt(P.get('count') || '1', 10) || 1)) : 8;
    $('#roleLabel').textContent = retry ? cfg.role + ' · Retry round' : cfg.role;
    $('#sessionTags').innerHTML = [cfg.level, cfg.type].filter(Boolean).map((t) => `<span>${esc(titleCase(t))}</span>`).join('');
    $('#personaName').textContent = cfg.persona ? titleCase(cfg.persona) : 'Senior Interviewer';
    $('#focusChips').innerHTML = cfg.focus.length
        ? cfg.focus.map((f) => `<span>${esc(titleCase(f))}</span>`).join('')
        : '<span class="none">General — all topics</span>';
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

            let q = '';
            if (level.includes('senior') || level.includes('lead') || level.includes('staff')) {
                q = `Welcome to your ${role} interview. Let's start with your architectural experience — walk me through the most technically complex system you've owned or designed recently, and the core trade-offs you made.`;
            } else if (level.includes('junior') || level.includes('entry') || level.includes('intern')) {
                q = `Welcome to your ${role} interview. Let's start with your background — can you walk me through a recent project you built that best demonstrates your problem-solving process and technical skills?`;
            } else {
                q = `Welcome to your ${role} interview. Let's begin with your technical background — can you walk me through the most challenging project you've worked on recently, and the key technical decisions you owned?`;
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

        async generateWithGemini(lastQuestion, candidateAnswer, mode, code) {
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
                    maxOutputTokens: 120,
                    topP: 0.95
                }
            };

            const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(key)}`;
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': key
                },
                body: JSON.stringify(payload)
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
                for (const p of pivots) {
                    if (!this.askedQuestions.has(p.toLowerCase())) {
                        this.askedQuestions.add(p.toLowerCase());
                        return p;
                    }
                }
            }

            // Check 2: Very brief answer (< 12 words)
            if (wordCount > 0 && wordCount < 12 && this.consecutiveFollowUps < 1) {
                this.consecutiveFollowUps++;
                const probe = "Thanks for that initial summary. Could you elaborate on the specific trade-offs you considered and what edge cases you had to account for?";
                this.askedQuestions.add(probe.toLowerCase());
                return probe;
            }

            // Check 3: Extract technical concepts & ask targeted follow-up (max 1 follow-up on topic)
            if (this.consecutiveFollowUps < 1) {
                if (/redis|cache|caching|memcached/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return "You highlighted caching. What cache invalidation strategy did you employ, and how did you prevent cache stampedes under high load?";
                }
                if (/react|hook|state|redux|zustand|context/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return "You mentioned state management. How did you structure state updates to minimize unnecessary re-renders across the component tree?";
                }
                if (/sql|postgres|database|query|index|nosql|mongo/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return "You brought up database queries. How did you optimize query execution plans and indexing, and what trade-offs did you encounter?";
                }
                if (/docker|k8s|kubernetes|aws|ci\/cd|pipeline|deploy/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return "You touched on deployment infrastructure. How did you configure observability and rollbacks in case a broken build reached production?";
                }
                if (/disagree|conflict|teammate|pushback|stakeholder/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return "You mentioned navigating that difference with your team. How did you build consensus without delaying the delivery timeline?";
                }
                if (/perf|speed|latency|slow|bundle|render/i.test(ans)) {
                    this.consecutiveFollowUps++;
                    return "You mentioned optimizing performance. What specific metrics or profiler tools did you use to measure the before and after?";
                }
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
            // Record answer in history
            this.history.push({
                q: lastQuestion,
                a: candidateAnswer,
                mode: meta.mode || 'text',
                code: meta.code || null
            });

            // 1. Try Gemini API first if key exists or can be loaded
            try {
                const geminiResp = await this.generateWithGemini(lastQuestion, candidateAnswer, meta.mode, meta.code);
                if (geminiResp && geminiResp.length > 15) {
                    this.askedQuestions.add(geminiResp.toLowerCase());
                    console.log('[MockMate] Generated response using Gemini API');
                    return geminiResp;
                }
            } catch (err) {
                console.log('[MockMate] Using local adaptive engine:', err.message);
            }

            // 2. Fall back to intelligent local adaptive NLP engine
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
    let pendingAnswer = null;
    let displayedQuestionIndex = 0;
    let lastRun = null; // { passed, total }
    const answers = [];
    let voiceUsed = false;
    const persistenceStatus = $('#persistenceStatus');
    let speechRequestId = 0;
    let speechAudio = null;
    let speechAudioUrl = null;

    function setPersistenceStatus(message, isError = false) {
        persistenceStatus.hidden = !message;
        persistenceStatus.textContent = message || '';
        persistenceStatus.classList.toggle('error', isError);
    }

    function createSessionId() {
        return 's' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
    }

    async function initializeInterviewSession() {
        submitBtn.disabled = true;
        inputDock.classList.add('locked');
        setPersistenceStatus('Connecting to your account…');
        try {
            const client = window.mockmateSupabase;
            if (!client || !window.isSupabaseConfigured()) {
                if (!cfg.sessionId) cfg.sessionId = createSessionId();
                sessionReady = true;
                submitBtn.disabled = false;
                inputDock.classList.remove('locked');
                setPersistenceStatus('Running in offline mode — answers saved locally only.');
                setTimeout(() => setPersistenceStatus(''), 4000);
                return;
            }

            const { data: { session }, error: authError } = await client.auth.getSession();
            if (authError) console.warn('[MockMate] Auth check warning:', authError.message);

            if (!cfg.sessionId) cfg.sessionId = createSessionId();

            if (session && session.user && session.user.id) {
                sessionUser = session.user;
                const sessionRecord = {
                    id: cfg.sessionId,
                    user_id: session.user.id,
                    role: cfg.role,
                    level: cfg.level || null,
                    type: cfg.type || null,
                    persona: cfg.persona || null,
                    session_length: cfg.sessionLength || 30,
                    focus_areas: cfg.focus,
                    job_description: sessionStorage.getItem('mm-job-description') || null,
                    resume_url: cfg.resumeUrl || null,
                    voice: false,
                    duration_sec: 0,
                    total: TOTAL,
                    retry_of: retry ? retryFrom : null
                };
                const { data: existing, error: lookupError } = await client
                    .from('interview_sessions')
                    .select('id')
                    .eq('id', cfg.sessionId)
                    .maybeSingle();
                if (lookupError) console.warn('[MockMate] Lookup warning:', lookupError.message);
                if (!existing) {
                    const { error: insertError } = await client.from('interview_sessions').insert(sessionRecord);
                    if (insertError) console.warn('[MockMate] Session insert warning:', insertError.message);
                    else console.log('[MockMate] Interview session saved to Supabase:', cfg.sessionId);
                } else {
                    console.log('[MockMate] Session already exists in Supabase:', cfg.sessionId);
                }
                sessionReady = true;
                submitBtn.disabled = false;
                inputDock.classList.remove('locked');
                setPersistenceStatus('Interview linked to your account ✓');
                setTimeout(() => setPersistenceStatus(''), 3500);
            } else {
                // Not signed in — try anon save (RLS allows anon inserts)
                const sessionRecord = {
                    id: cfg.sessionId,
                    user_id: null,
                    role: cfg.role,
                    level: cfg.level || null,
                    type: cfg.type || null,
                    persona: cfg.persona || null,
                    session_length: cfg.sessionLength || 30,
                    focus_areas: cfg.focus,
                    job_description: sessionStorage.getItem('mm-job-description') || null,
                    resume_url: cfg.resumeUrl || null,
                    voice: false,
                    duration_sec: 0,
                    total: TOTAL,
                    retry_of: retry ? retryFrom : null
                };
                const { data: existing } = await client
                    .from('interview_sessions')
                    .select('id')
                    .eq('id', cfg.sessionId)
                    .maybeSingle();
                if (!existing) {
                    const { error: insertError } = await client.from('interview_sessions').insert(sessionRecord);
                    if (insertError) console.warn('[MockMate] Anon session insert failed:', insertError.message);
                    else console.log('[MockMate] Anon session saved to Supabase:', cfg.sessionId);
                }
                sessionReady = true;
                submitBtn.disabled = false;
                inputDock.classList.remove('locked');
                setPersistenceStatus('Interview running — sign in to save to your account.');
                setTimeout(() => setPersistenceStatus(''), 4500);
            }
        } catch (error) {
            console.error('[MockMate] Session init error:', error);
            if (!cfg.sessionId) cfg.sessionId = createSessionId();
            sessionReady = true;
            submitBtn.disabled = false;
            inputDock.classList.remove('locked');
            setPersistenceStatus('Could not connect — saving locally only.');
            setTimeout(() => setPersistenceStatus(''), 4000);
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

    function typeInto(el, text, speed = 14) {
        return new Promise((resolve) => {
            el.textContent = '';
            const node = document.createTextNode('');
            const caret = document.createElement('span');
            caret.className = 'caret';
            el.append(node, caret);
            if (reduceMotion) { node.data = text; caret.remove(); resolve(); return; }
            let i = 0;
            (function tick() {
                // type a few characters per frame so long answers stay snappy
                const step = text.length > 160 ? 2 : 1;
                node.data = text.slice(0, i += step);
                if (i < text.length) setTimeout(tick, speed);
                else { caret.remove(); scrollLatest(true); resolve(); }
            })();
        });
    }

    function aiBubble(questionText, questionIndex) {
        const div = document.createElement('div');
        div.className = 'chat-bubble ai-bubble';
        div.dataset.questionIndex = String(questionIndex);
        div.innerHTML = `<div class="bubble-header"><span class="bubble-avatar">${mark(26)}</span><span>MockMate AI</span><span class="bubble-tag">Interviewer</span><span class="question-audio-controls"><button type="button" class="question-audio-btn question-listen" data-question-index="${questionIndex}" aria-label="Listen to current question" title="Listen to question"><i class="bi bi-volume-up-fill" aria-hidden="true"></i></button><button type="button" class="question-audio-btn question-stop" aria-label="Stop question speech" title="Stop speech" disabled><i class="bi bi-stop-fill" aria-hidden="true"></i></button></span></div><div class="bubble-text"></div><span class="question-tts-status" aria-live="polite"></span>`;
        chatHistory.appendChild(div);
        const listenButton = $('.question-listen', div);
        const stopButton = $('.question-stop', div);
        const status = $('.question-tts-status', div);
        listenButton.disabled = true;
        listenButton.addEventListener('click', () => speakQuestion(questionText, questionIndex, status, listenButton, stopButton));
        stopButton.addEventListener('click', () => {
            stopQuestionSpeech();
            status.textContent = '';
        });
        return $('.bubble-text', div);
    }

    function userBubble(text, code) {
        const div = document.createElement('div');
        div.className = 'chat-bubble user-bubble';
        div.innerHTML = '<div class="bubble-header"><span class="bubble-avatar you">You</span><span>Your answer</span></div><div class="bubble-text"></div>';
        $('.bubble-text', div).textContent = text;
        if (code) {
            const pre = document.createElement('pre');
            pre.className = 'bubble-code';
            pre.textContent = code;
            div.appendChild(pre);
        }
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
        statusEl.textContent = 'Generating speech…';

        try {
            const client = window.mockmateSupabase;
            if (!sessionReady || !client) throw new Error('Supabase client not available — using browser speech.');
            const { data, error } = await client.functions.invoke('gemini-tts', { body: { text } });
            if (requestId !== speechRequestId) return;
            if (error) throw error;
            if (!data?.audioBase64) throw new Error(data?.error || 'Gemini returned no audio.');

            const bytes = Uint8Array.from(atob(data.audioBase64), character => character.charCodeAt(0));
            speechAudioUrl = URL.createObjectURL(new Blob([bytes], { type: data.mimeType || 'audio/wav' }));
            speechAudio = new Audio(speechAudioUrl);
            speechAudio.onended = () => {
                if (requestId !== speechRequestId) return;
                statusEl.textContent = '';
                stopButton.disabled = true;
                speechAudio = null;
                if (speechAudioUrl) URL.revokeObjectURL(speechAudioUrl);
                speechAudioUrl = null;
            };
            await speechAudio.play();
            statusEl.textContent = 'Speaking with Gemini.';
            listenButton.disabled = false;
            listenButton.removeAttribute('aria-busy');
        } catch (error) {
            if (requestId !== speechRequestId) return;
            console.warn('Gemini TTS unavailable; using browser speech:', error);
            statusEl.textContent = 'Gemini speech unavailable. Using browser voice.';
            listenButton.disabled = false;
            listenButton.removeAttribute('aria-busy');
            playBrowserSpeech(text, statusEl, stopButton, requestId);
        }
    }

    // First question
    typeInto(aiBubble(currentQuestionText, 1), currentQuestionText, 16).then(() => {
        setTimeout(() => enableQuestionAudio(1), reduceMotion ? 0 : 550);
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

    const HINTS = { text: 'Tip: structure it with STAR', voice: 'Speak naturally — edit the text before sending', code: 'Run your tests, then submit' };
    const LABELS = { text: 'Submit Answer', voice: 'Submit Answer', code: 'Submit Solution' };

    tabs.forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.mode)));

    function setMode(mode) {
        if (mode === currentMode) return;
        if (currentMode === 'voice') stopVoice();
        currentMode = mode;
        tabs.forEach((t) => t.classList.toggle('active', t.dataset.mode === mode));
        moveIndicator();
        $$('.mode-view').forEach((v) => v.classList.toggle('active', v.dataset.view === mode));
        $('#dockHint').textContent = HINTS[mode];
        submitLabel.textContent = LABELS[mode];
        $('#dockKbd').style.visibility = mode === 'text' ? 'visible' : 'hidden';
        const split = mode === 'code';
        workspace.classList.toggle('split-mode', split);
        workspace.classList.toggle('center-mode', !split);
        if (split) {
            setTimeout(() => { cm.refresh(); cm.focus(); }, 60);
            if (innerWidth < 1024) setTimeout(() => $('#codePanel').scrollIntoView({ behavior: 'smooth' }), 120);
        }
        if (mode === 'voice') { sizeWave(); startWaveLoop(); }
    }

    /* ───────────── 6. Text input extras ───────────── */
    textInput.addEventListener('input', () => { $('#charCount').textContent = textInput.value.length; });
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

    /* ───────────── 8. Code editor ───────────── */
    let problemTests = null;
    function getProblemTests() {
        if (!problemTests) {
            const big = Array.from({ length: 20000 }, (_, i) => i + 1);
            problemTests = [
            { name: 'Example 1 · [2,7,11,15], 9', args: [[2, 7, 11, 15], 9], expected: [0, 1] },
            { name: 'Example 2 · [3,2,4], 6', args: [[3, 2, 4], 6], expected: [1, 2] },
            { name: 'Duplicates · [3,3], 6', args: [[3, 3], 6], expected: [0, 1] },
            { name: 'Large input · 20,000 items', args: [big, 39999], expected: [19998, 19999] }
            ];
        }
        return problemTests;
    }

    const LANGS = {
        javascript: { name: 'JavaScript', badge: 'JS', file: 'solution.js', mode: 'javascript', indent: 2, runs: 'browser', starter:
`/**
 * @param {number[]} nums
 * @param {number} target
 * @returns {number[]}
 */
function solve(nums, target) {
  // Write your solution here

}
` },
        typescript: { name: 'TypeScript', badge: 'TS', file: 'solution.ts', mode: { name: 'javascript', typescript: true }, indent: 2, runs: 'browser', starter:
`function solve(nums: number[], target: number): number[] {
  // Write your solution here
  return [];
}
` },
        python: { name: 'Python', badge: 'PY', file: 'solution.py', mode: 'python', indent: 4, runs: 'browser', starter:
`def solve(nums, target):
    # Write your solution here
    pass
` },
        java: { name: 'Java', badge: 'JV', file: 'Solution.java', mode: 'text/x-java', indent: 4, runs: 'remote', starter:
`import java.util.*;

public class Solution {
    static int[] solve(int[] nums, int target) {
        // Write your solution here
        return new int[]{};
    }

    public static void main(String[] args) {
        System.out.println(Arrays.toString(solve(new int[]{2, 7, 11, 15}, 9)));
    }
}
` },
        cpp: { name: 'C++', badge: 'C++', file: 'main.cpp', mode: 'text/x-c++src', indent: 4, runs: 'remote', starter:
`#include <bits/stdc++.h>
using namespace std;

vector<int> solve(vector<int>& nums, int target) {
    // Write your solution here
    return {};
}

int main() {
    vector<int> nums = {2, 7, 11, 15};
    auto r = solve(nums, 9);
    for (int x : r) cout << x << " ";
    cout << endl;
    return 0;
}
` }
    };

    let currentLang = 'javascript';
    const savedCode = {};
    const codePanel = $('#codePanel');

    const cmOpts = () => ({
        value: LANGS[currentLang].starter, mode: LANGS[currentLang].mode, theme: 'mm',
        lineNumbers: true, tabSize: LANGS[currentLang].indent, indentUnit: LANGS[currentLang].indent,
        autoCloseBrackets: true, matchBrackets: true, styleActiveLine: true, lineWrapping: false,
        extraKeys: {
            Tab: (c) => (c.somethingSelected() ? c.indentSelected('add') : c.replaceSelection(' '.repeat(c.getOption('indentUnit')), 'end')),
            'Shift-Tab': (c) => c.indentSelected('subtract'),
            'Ctrl-Enter': () => runTests(), 'Cmd-Enter': () => runTests()
        }
    });

    let cm;
    if (typeof CodeMirror !== 'undefined') {
        cm = CodeMirror($('#editorHost'), cmOpts());
        cm.on('cursorActivity', () => { const c = cm.getCursor(); $('#stLn').textContent = c.line + 1; $('#stCol').textContent = c.ch + 1; });
    } else {
        // Offline fallback: plain textarea with the same tiny API
        const ta = document.createElement('textarea');
        ta.style.cssText = 'width:100%;height:100%;padding:14px;background:transparent;color:#E2E8F0;border:0;outline:0;font:14px/1.7 monospace;resize:none';
        ta.value = LANGS[currentLang].starter;
        $('#editorHost').appendChild(ta);
        cm = { getValue: () => ta.value, setValue: (v) => { ta.value = v; }, setOption() {}, refresh() {}, focus: () => ta.focus(), on() {} };
        toast('Editor library could not load — using a basic editor.');
    }

    function setLang(key) {
        if (key === currentLang) return;
        savedCode[currentLang] = cm.getValue();
        currentLang = key;
        const L = LANGS[key];
        cm.setOption('mode', L.mode);
        cm.setOption('tabSize', L.indent);
        cm.setOption('indentUnit', L.indent);
        cm.setValue(savedCode[key] ?? L.starter);
        $('#langBadge').textContent = L.badge; $('#langName').textContent = L.name;
        $('#fileBadge').textContent = L.badge; $('#fileName').textContent = L.file;
        $('#stLang').textContent = L.name;
        $('#runLabel').textContent = L.runs === 'browser' ? 'Run Tests' : 'Run';
        lastRun = null;
        if (L.runs === 'remote' && !RUNNER_URL) toast(`${L.name}: editing works here — set RUNNER_URL in interview.js to execute it.`, 4200);
        setTimeout(() => cm.refresh(), 30);
    }

    // Language picker
    const langBtn = $('#langBtn'), langMenu = $('#langMenu');
    langMenu.innerHTML = Object.entries(LANGS).map(([k, L]) =>
        `<li role="option" data-lang="${k}" class="${k === currentLang ? 'active' : ''}"><span class="lang-badge">${L.badge}</span>${L.name}<small class="${L.runs === 'browser' ? 'live' : ''}">${L.runs === 'browser' ? 'Runs in browser' : (RUNNER_URL ? 'Remote runner' : 'Editor only')}</small></li>`).join('');
    function closeLang() { langMenu.classList.remove('open'); langBtn.setAttribute('aria-expanded', 'false'); }
    langBtn.addEventListener('click', (e) => { e.stopPropagation(); const o = langMenu.classList.toggle('open'); langBtn.setAttribute('aria-expanded', String(o)); });
    langMenu.addEventListener('click', (e) => {
        const li = e.target.closest('li'); if (!li) return;
        $$('li', langMenu).forEach((x) => x.classList.toggle('active', x === li));
        setLang(li.dataset.lang); closeLang();
    });
    document.addEventListener('click', closeLang);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLang(); });

    $('#resetCodeBtn').addEventListener('click', () => { cm.setValue(LANGS[currentLang].starter); lastRun = null; toast('Code reset to the starter template.'); });

    // Console tabs
    let consoleTab = 'tests', lastRender = { tests: null, logs: null };
    $$('.console-tab').forEach((t) => t.addEventListener('click', () => { consoleTab = t.dataset.ctab; $$('.console-tab').forEach((x) => x.classList.toggle('active', x === t)); drawConsole(); }));

    /* ── Runners ── */
    function jsWorkerMain() {
        self.onmessage = (e) => {
            const { code, tests } = e.data; const logs = [];
            const fmt = (a) => a.map((x) => { if (typeof x === 'string') return x; try { return JSON.stringify(x); } catch (_) { return String(x); } }).join(' ');
            ['log', 'info', 'warn', 'error'].forEach((k) => { console[k] = (...a) => logs.push((k === 'error' || k === 'warn' ? '! ' : '') + fmt(a)); });
            let fn;
            try {
                fn = (new Function(code + '\n;return typeof solve === "function" ? solve : undefined;'))();
                if (!fn) throw new Error('Define a function named "solve".');
            } catch (err) { self.postMessage({ error: String(err && err.message || err), logs }); return; }
            const norm = (a) => (Array.isArray(a) && a.length === 2 ? [...a].sort((x, y) => x - y).join(',') : null);
            const results = tests.map((t) => {
                const args = JSON.parse(JSON.stringify(t.args)); const t0 = performance.now(); let out, err = null;
                try { out = fn(...args); } catch (ex) { err = String(ex); }
                const ms = performance.now() - t0;
                let safe; try { safe = JSON.parse(JSON.stringify(out === undefined ? null : out)); } catch (_) { safe = String(out); }
                return { name: t.name, pass: !err && norm(out) !== null && norm(out) === norm(t.expected), ms, out: err ? null : safe, err, expected: t.expected };
            });
            self.postMessage({ results, logs });
        };
    }

    function pyWorkerMain() {
        let py = null;
        self.onmessage = async (e) => {
            const { id, code, tests, harness } = e.data;
            try {
                if (!py) {
                    self.postMessage({ id, type: 'status', text: 'Loading Python runtime (first run only)…' });
                    importScripts('https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js');
                    py = await loadPyodide();
                }
                py.globals.set('USER_CODE', code);
                py.globals.set('TESTS_JSON', JSON.stringify(tests));
                const out = await py.runPythonAsync(harness);
                self.postMessage({ id, type: 'done', payload: JSON.parse(out) });
            } catch (ex) { self.postMessage({ id, type: 'error', message: String(ex && ex.message || ex) }); }
        };
    }

    const PY_HARNESS = `
import json, io, time, traceback
from contextlib import redirect_stdout
buf = io.StringIO(); ns = {}; results = []; err = None
try:
    with redirect_stdout(buf):
        exec(USER_CODE, ns)
    fn = ns.get('solve')
    if fn is None:
        raise NameError('Define a function named solve')
    for t in json.loads(TESTS_JSON):
        t0 = time.perf_counter(); out = None; e = None
        try:
            with redirect_stdout(buf):
                out = fn(*t['args'])
        except Exception as ex:
            e = type(ex).__name__ + ': ' + str(ex)
        ms = (time.perf_counter() - t0) * 1000
        ok = e is None and isinstance(out, (list, tuple)) and len(out) == 2 and sorted(out) == sorted(t['expected'])
        results.append({'name': t['name'], 'pass': ok, 'ms': ms, 'out': list(out) if isinstance(out, (list, tuple)) else None, 'err': e, 'expected': t['expected']})
except Exception:
    err = traceback.format_exc(limit=3)
json.dumps({'results': results, 'logs': buf.getvalue().splitlines(), 'error': err})
`;

    function blobWorker(fn) {
        const url = URL.createObjectURL(new Blob([`(${fn.toString()})()`], { type: 'text/javascript' }));
        const w = new Worker(url);
        return { w, url };
    }

    function runJs(code, timeout = 4000) {
        return new Promise((resolve) => {
            const { w, url } = blobWorker(jsWorkerMain);
            const done = (v) => { clearTimeout(timer); w.terminate(); URL.revokeObjectURL(url); resolve(v); };
            const timer = setTimeout(() => done({ timeout: true }), timeout);
            w.onmessage = (e) => done(e.data);
            w.onerror = (e) => done({ error: e.message || 'Script error' });
            w.postMessage({ code, tests: getProblemTests() });
        });
    }

    let pyW = null, pyId = 0, pyWarm = false;
    function runPython(code) {
        return new Promise((resolve) => {
            if (!pyW) { pyW = blobWorker(pyWorkerMain); pyWarm = false; }
            const id = ++pyId;
            const limit = () => (pyWarm ? 8000 : 60000); // first run downloads the runtime
            let timer = setTimeout(fail, limit());
            function fail() { pyW.w.terminate(); URL.revokeObjectURL(pyW.url); pyW = null; resolve({ timeout: true }); }
            pyW.w.onmessage = (e) => {
                if (e.data.id !== id) return;
                if (e.data.type === 'status') { setStatus(e.data.text, true); return; }
                clearTimeout(timer);
                if (e.data.type === 'done') { pyWarm = true; resolve(e.data.payload); }
                else resolve({ error: e.data.message });
            };
            pyW.w.onerror = (e) => { clearTimeout(timer); resolve({ error: e.message || 'Python worker error' }); };
            pyW.w.postMessage({ id, code, tests: getProblemTests(), harness: PY_HARNESS });
        });
    }

    let tsLoading = null;
    function loadTs() {
        if (window.ts) return Promise.resolve();
        if (!tsLoading) tsLoading = new Promise((res, rej) => {
            const s = document.createElement('script');
            s.src = 'https://cdnjs.cloudflare.com/ajax/libs/typescript/5.4.5/typescript.min.js';
            s.onload = res; s.onerror = () => rej(new Error('Could not load the TypeScript compiler.'));
            document.head.appendChild(s);
        });
        return tsLoading;
    }

    async function runRemote(code) {
        const L = LANGS[currentLang];
        if (!RUNNER_URL) return { logs: [`! ${L.name} can be edited here, but running it needs a backend.`, 'Set RUNNER_URL at the top of interview.js to a Piston-compatible endpoint.'], noTests: true };
        try {
            const res = await fetch(RUNNER_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ language: currentLang === 'cpp' ? 'c++' : 'java', version: '*', files: [{ name: L.file, content: code }] }) });
            const j = await res.json(); const r = j.run || {};
            const logs = ((r.stdout || '') + (r.stderr ? '\n! ' + r.stderr : '')).split('\n').filter((l) => l !== '');
            return { logs: logs.length ? logs : ['(no output)'], noTests: true };
        } catch (ex) { return { error: 'Runner request failed: ' + ex.message }; }
    }

    /* ── Run flow + rendering ── */
    let running = false;
    function setStatus(text, busyDot) { $('#statusText').textContent = text; $('#statusDot').classList.toggle('busy', !!busyDot); }

    async function runTests() {
        if (running) return;
        running = true;
        codePanel.classList.add('running');
        $('#runLabel').textContent = 'Running…';
        setStatus('Running…', true);
        consoleTab = 'tests';
        $$('.console-tab').forEach((x) => x.classList.toggle('active', x.dataset.ctab === 'tests'));
        $('#testBody').innerHTML = '<div class="skeleton"></div>'.repeat(4);
        $('#consoleSummary').innerHTML = '';
        const L = LANGS[currentLang];
        let code = cm.getValue(), res;
        const t0 = performance.now();
        try {
            if (currentLang === 'javascript') res = await runJs(code);
            else if (currentLang === 'typescript') {
                setStatus('Compiling TypeScript…', true);
                await loadTs();
                const out = window.ts.transpileModule(code, { compilerOptions: { target: window.ts.ScriptTarget.ES2020 } });
                res = await runJs(out.outputText);
            } else if (currentLang === 'python') res = await runPython(code);
            else res = await runRemote(code);
        } catch (ex) { res = { error: ex.message || String(ex) }; }

        lastRender = { tests: res, logs: res };
        lastRun = res.results ? { passed: res.results.filter((r) => r.pass).length, total: res.results.length } : null;
        drawConsole();
        running = false;
        codePanel.classList.remove('running');
        $('#runLabel').textContent = L.runs === 'browser' ? 'Run Tests' : 'Run';
        setStatus(`Done in ${Math.round(performance.now() - t0)} ms`);
        if (lastRun) {
            if (lastRun.passed === lastRun.total) celebrate();
            else { codePanel.classList.remove('shake'); void codePanel.offsetWidth; codePanel.classList.add('shake'); }
        }
    }

    function drawConsole() {
        const body = $('#testBody'), sum = $('#consoleSummary'), res = lastRender.tests;
        if (!res) return;
        if (consoleTab === 'console') {
            const logs = res.logs || [];
            body.innerHTML = logs.length ? logs.map((l) => `<div class="log-line ${l.startsWith('!') ? 'err' : ''}">${esc(l.replace(/^! /, ''))}</div>`).join('') : '<div class="log-empty">Nothing printed. Use console.log() / print() to debug.</div>';
            return;
        }
        if (res.timeout) { body.innerHTML = '<div class="test-row test-fail"><span class="test-ico">!</span><div><span class="test-name">Time limit exceeded</span><span class="test-detail">Your code ran too long — check for an infinite loop or an O(n²) approach.</span></div></div>'; sum.innerHTML = '<span class="pill pill-fail">Timeout</span>'; return; }
        if (res.error) { body.innerHTML = `<div class="test-row test-fail"><span class="test-ico">!</span><div><span class="test-name">Error</span><span class="test-detail">${esc(res.error)}</span></div></div>`; sum.innerHTML = '<span class="pill pill-fail">Error</span>'; return; }
        if (res.noTests) { body.innerHTML = (res.logs || []).map((l) => `<div class="log-line ${l.startsWith('!') ? 'err' : ''}">${esc(l.replace(/^! /, ''))}</div>`).join(''); sum.innerHTML = ''; return; }
        const passed = res.results.filter((r) => r.pass).length, total = res.results.length;
        sum.innerHTML = `<span class="pill ${passed === total ? 'pill-pass' : 'pill-fail'}">${passed}/${total} passed</span><span class="console-bar" style="--p:0%"><i></i></span>`;
        requestAnimationFrame(() => requestAnimationFrame(() => $('.console-bar', sum).style.setProperty('--p', (passed / total * 100) + '%')));
        body.innerHTML = res.results.map((r, i) => {
            const ms = r.ms < 1 ? '<1 ms' : Math.round(r.ms) + ' ms';
            const detail = r.pass ? '' : `<span class="test-detail">${r.err ? esc(r.err) : `Expected ${esc(JSON.stringify(r.expected))}, got ${esc(JSON.stringify(r.out))}`}</span>`;
            return `<div class="test-row ${r.pass ? 'test-pass' : 'test-fail'}" style="--i:${i}"><span class="test-ico">${r.pass ? '✓' : '✕'}</span><div style="flex:1;min-width:0"><span class="test-name">${esc(r.name)}</span>${detail}</div><span class="test-ms">${ms}</span></div>`;
        }).join('');
    }

    function celebrate() {
        const banner = document.createElement('div');
        banner.className = 'ide-banner';
        banner.innerHTML = '<svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="m3 8.5 3.2 3.2L13 4.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg> All tests passed';
        codePanel.appendChild(banner);
        requestAnimationFrame(() => banner.classList.add('show'));
        setTimeout(() => banner.remove(), 2700);
        if (reduceMotion) return;
        const r = $('#runTestsBtn').getBoundingClientRect();
        const colors = ['#34D399', '#6EE7B7', '#0E9F7E', '#FDBA74', '#E2E8F0'];
        for (let i = 0; i < 26; i++) {
            const c = document.createElement('i');
            c.className = 'confetti';
            const a = Math.random() * Math.PI * 2, d = 70 + Math.random() * 140;
            c.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;background:${colors[i % colors.length]};--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d + 40}px;--rot:${Math.random() * 720 - 360}deg`;
            document.body.appendChild(c);
            setTimeout(() => c.remove(), 1200);
        }
    }

    $('#runTestsBtn').addEventListener('click', runTests);

    /* ───────────── 9. Submit → next question ───────────── */
    submitBtn.addEventListener('click', submitAnswer);

    async function saveAnswerToSupabase(answer) {
        if (!sessionReady) throw new Error('Interview session not ready. Please wait and try again.');
        const client = window.mockmateSupabase;
        if (!client || !window.isSupabaseConfigured()) {
            console.log('[MockMate] No Supabase — answer saved locally only.');
            return;
        }
        const savedText = answer.mode === 'code' ? (answer.code || answer.a) : answer.a;
        const { data: existing, error: lookupError } = await client
            .from('session_answers')
            .select('q, a, mode')
            .eq('session_id', cfg.sessionId)
            .eq('question_index', answer.questionIndex)
            .limit(1)
            .maybeSingle();
        if (lookupError) {
            console.warn('[MockMate] Answer lookup warning:', lookupError.message);
        } else if (existing) {
            if (existing.q === answer.q && existing.a === savedText && existing.mode === answer.mode) return;
            console.warn('[MockMate] Answer already saved for this question — skipping duplicate.');
            return;
        }

        const { error } = await client.from('session_answers').insert({
            session_id: cfg.sessionId,
            question_index: answer.questionIndex,
            q: answer.q,
            a: savedText || '',
            mode: answer.mode
        });
        if (error) throw error;
    }

    async function submitAnswer() {
        if (busy) return;
        let text = '', code = null;
        if (currentMode === 'voice') { stopVoice(); text = transcript.textContent.trim(); }
        else if (currentMode === 'code') {
            code = cm.getValue().trim();
            const status = lastRun ? `${lastRun.passed}/${lastRun.total} tests passing` : 'tests not run yet';
            text = `Submitted a ${LANGS[currentLang].name} solution — ${status}.`;
        } else text = textInput.value.trim();

        if (!text) {
            toast(currentMode === 'voice' ? 'Say something first, then submit.' : 'Write your answer first, then submit.');
            inputDock.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 320 });
            return;
        }

        busy = true;
        inputDock.classList.add('locked');
        submitLabel.textContent = 'Analyzing…';
        if (!pendingAnswer) {
            pendingAnswer = {
                questionIndex: questionCount,
                q: currentQuestionText,
                a: text,
                code,
                mode: currentMode,
                bubble: userBubble(text, code)
            };
        }
        const typing = typingBubble();
        try {
            await saveAnswerToSupabase(pendingAnswer);
        } catch (error) {
            // Log but don't block — answer is still kept in memory
            console.warn('[MockMate] Answer save warning:', error.message);
            setPersistenceStatus('Answer saved locally (cloud sync failed).', false);
            setTimeout(() => setPersistenceStatus(''), 3000);
        }
        const savedAnswer = pendingAnswer;
        answers.push({ q: savedAnswer.q, a: savedAnswer.a, code: savedAnswer.code, mode: savedAnswer.mode });
        pendingAnswer = null;
        if (savedAnswer.mode === 'voice') voiceUsed = true;
        answered++;
        setPersistenceStatus('');

        if (answered >= TOTAL) {
            typing.remove();
            finishInterview();
            return;
        }

        // Generate dynamic AI response & next question
        let nextQuestion = '';
        try {
            nextQuestion = await aiEngine.generateNextQuestion(savedAnswer.q, savedAnswer.a, cfg, {
                mode: savedAnswer.mode,
                code: savedAnswer.code,
                questionIndex: questionCount,
                total: TOTAL
            });
        } catch (err) {
            console.warn('[MockMate] AI engine generation error:', err);
            nextQuestion = aiEngine.generateLocalAdaptiveQuestion(savedAnswer.q, savedAnswer.a, cfg);
        }

        stopQuestionSpeech();
        typing.remove();

        questionCount++;
        currentQuestionText = nextQuestion || aiEngine.generateLocalAdaptiveQuestion(savedAnswer.q, savedAnswer.a, cfg);
        updateProgress();
        await typeInto(aiBubble(currentQuestionText, questionCount), currentQuestionText, 14);
        setTimeout(() => enableQuestionAudio(questionCount), reduceMotion ? 0 : 550);

        textInput.value = ''; $('#charCount').textContent = '0';
        finalText = ''; transcript.textContent = '';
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
