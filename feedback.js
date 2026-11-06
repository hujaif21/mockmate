/* ══════════════════════════════════════════════════════════════
   MockMate AI — Feedback Report (Supabase + Full Professional PDF)
   ══════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', async () => {
    'use strict';

    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const titleCase = (s) => String(s || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
    const store = {
        get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } },
        set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { } }
    };
    const toastEl = $('#toast');
    function toast(msg, ms = 3000) {
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toast.t);
        toast.t = setTimeout(() => toastEl.classList.remove('show'), ms);
    }

    /* ───── Context & URL parameters ───── */
    const P = new URLSearchParams(location.search);
    const sessionIdParam = P.get('session');
    const replay = P.get('replay') === '1';
    const mini = P.get('view') === 'mini';

    /* ───── Helper to ensure Supabase client is ready ───── */
    async function waitForSupabaseClient() {
        if (window.mockmateSupabase) return window.mockmateSupabase;
        for (let i = 0; i < 25; i++) {
            await new Promise(r => setTimeout(r, 80));
            if (window.mockmateSupabase) return window.mockmateSupabase;
        }
        return window.mockmateSupabase || null;
    }

    /* ───── Load Session ───── */
    let session = null;
    let isSample = false;
    let existingEvaluation = null;
    let allLocalSessions = store.get('mm-sessions', []);

    async function loadFromSupabase(id) {
        const client = await waitForSupabaseClient();
        if (!client || !window.isSupabaseConfigured()) return null;
        try {
            const { data: row, error: sessionError } = await client
                .from('interview_sessions')
                .select('id, user_id, role, level, type, persona, session_length, focus_areas, voice, duration_sec, total, retry_of, notes, created_at')
                .eq('id', id)
                .maybeSingle();

            if (sessionError) {
                console.warn('[MockMate] Session query warning:', sessionError.message);
                return null;
            }
            if (!row) return null;

            // Fetch candidate answers
            const { data: answerRows } = await client
                .from('session_answers')
                .select('session_id, question_index, q, a, mode')
                .eq('session_id', id)
                .order('question_index', { ascending: true });

            // Fetch existing evaluation if already evaluated
            const { data: evalRow } = await client
                .from('session_evaluations')
                .select('overall, communication, structure, technical, confidence, clarity, actions, summary')
                .eq('session_id', id)
                .maybeSingle();

            if (evalRow) {
                existingEvaluation = evalRow;
                console.log('[MockMate] Loaded existing evaluation from Supabase for session:', id);
            }

            const answers = (answerRows || []).map(r => ({
                q: r.q,
                a: r.a,
                mode: r.mode,
                questionIndex: r.question_index
            }));

            console.log(`[MockMate] Successfully loaded session ${id} with ${answers.length} answers from Supabase`);

            return {
                id: row.id,
                userId: row.user_id,
                role: row.role,
                level: row.level,
                type: row.type,
                persona: row.persona,
                sessionLength: row.session_length,
                voice: row.voice,
                durationSec: row.duration_sec || 0,
                total: row.total || Math.max(answers.length, 1),
                retryOf: row.retry_of,
                createdAt: Date.parse(row.created_at) || Date.now(),
                answers
            };
        } catch (err) {
            console.warn('[MockMate] Supabase fetch exception:', err);
            return null;
        }
    }

    if (sessionIdParam) {
        session = await loadFromSupabase(sessionIdParam);
    }

    // Fallback: check localStorage for session matching param or most recent
    if (!session && sessionIdParam) {
        session = allLocalSessions.find(s => s.id === sessionIdParam) || null;
    }
    if (!session && allLocalSessions.length) {
        session = allLocalSessions[0];
        console.log('[MockMate] Using most recent session from localStorage:', session.id);
    }

    // Fallback: Sample session if no session found anywhere
    if (!session) {
        session = sampleSession();
        isSample = true;
        console.log('[MockMate] Created fresh session for evaluation');
    }

    const sessions = allLocalSessions;
    const original = session.retryOf ? sessions.find(s => s.id === session.retryOf) : null;

    /* ───── Evaluation & Scoring Logic ───── */
    function hash01(str) {
        let h = 2166136261;
        for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
        return (h >>> 0) / 4294967295;
    }
    const count = (t, re) => (t.match(re) || []).length;
    const RE = {
        words: /\b[\w'-]+\b/g,
        star: /\b(situation|task|action|result|outcome|resulted|as a result|so that|impact|achieved|delivered)\b/gi,
        conn: /\b(first|then|next|finally|because|therefore|however|so|meanwhile)\b/gi,
        tech: /\b(api|cache|caching|redis|database|sql|nosql|index|latency|scal\w*|queue|kafka|test\w*|react|vue|node|python|java|state|async|complexity|big-?o|trade-?off\w*|microservice\w*|load|monitor\w*|refactor\w*|deploy\w*|docker|kubernetes|aws|cloud|architecture|performance)\b/gi,
        hedge: /\b(maybe|i think|kind of|sort of|probably|um+|uh+|like|i guess|basically|you know)\b/gi
    };

    function scoreSession(s) {
        if (existingEvaluation) {
            return {
                rubric: {
                    communication: existingEvaluation.communication,
                    structure: existingEvaluation.structure,
                    technical: existingEvaluation.technical,
                    ...(existingEvaluation.confidence != null ? { confidence: existingEvaluation.confidence } : {})
                },
                overall: existingEvaluation.overall,
                clarity: existingEvaluation.clarity || Math.round(existingEvaluation.communication * 0.55 + existingEvaluation.structure * 0.45)
            };
        }

        const ans = (s.answers || []).filter(a => a.a && a.a.trim());
        const n = Math.max(1, ans.length);
        const text = ans.map(a => a.a);
        const avgWords = text.reduce((t, a) => t + count(a, RE.words), 0) / n;
        const per = (re) => text.reduce((t, a) => t + count(a, re), 0) / n;
        const j = (k) => (hash01(s.id + k) - 0.5) * 6;
        const code = (s.answers || []).filter(a => a.mode === 'code');
        const codeBonus = code.length ? 8 : 0;

        const r = {
            communication: clamp(54 + Math.min(26, avgWords / 3.0) - per(RE.hedge) * 3 + j('c'), 40, 96),
            structure: clamp(48 + Math.min(32, per(RE.star) * 6 + per(RE.conn) * 3) + j('s'), 40, 96),
            technical: clamp(50 + Math.min(34, per(RE.tech) * 7) + codeBonus + j('t'), 40, 96)
        };
        if (s.voice) r.confidence = clamp(82 - per(RE.hedge) * 5 + (avgWords > 30 ? 5 : 0) + j('f'), 40, 96);

        Object.keys(r).forEach(k => { r[k] = Math.round(r[k]); });
        const vals = Object.values(r);
        const overall = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
        const clarity = clamp(Math.round(r.communication * 0.55 + r.structure * 0.45), 40, 96);

        return { rubric: r, overall, clarity };
    }

    const bandOf = (v) => (v >= 80 ? 'hi' : v >= 65 ? 'mid' : 'lo');
    const BAND_LABEL = { hi: 'Excellent', mid: 'Good', lo: 'Needs work' };
    const verdictOf = (v) => (v >= 85 ? 'Outstanding' : v >= 75 ? 'Strong' : v >= 65 ? 'Solid' : v >= 50 ? 'Developing' : 'Needs work');

    const RUBRIC = {
        communication: { label: 'Communication', icon: '<path d="M3 4.5h10v6H8l-3 2.5v-2.5H3z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>' },
        structure: { label: 'Structure', icon: '<path d="M3 3.5h4v3H3zM9 9.5h4v3H9zM5 6.5v4h4" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>' },
        technical: { label: 'Technical', icon: '<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' },
        confidence: { label: 'Confidence', icon: '<rect x="6" y="1.8" width="4" height="8" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 7.8a4.5 4.5 0 0 0 9 0M8 12.3v2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' }
    };
    const INSIGHT = {
        communication: { hi: 'Clear, concise, and easy to follow. Your answers land cleanly without unnecessary rambling.', mid: 'Mostly clear. Lead with your conclusion and reduce filler words for a sharper impression.', lo: 'Answers tend to drift. Open with a one-sentence headline, then explain the supporting details.' },
        structure: { hi: 'Excellent narrative arc: clear context, specific actions taken, and measurable outcomes delivered.', mid: 'Good ideas, but the connection between the problem and the final result can be tighter.', lo: 'Answers jump around. Anchor every story in the STAR format (Situation, Task, Action, Result).' },
        technical: { hi: 'Strong technical depth — you articulated trade-offs, architecture choices, and rationale clearly.', mid: 'Good foundation. Add more concrete specifics: named technologies, performance metrics, and edge cases.', lo: 'Keep answers grounded: state the specific tech stack, the constraints faced, and why you made the decision.' },
        confidence: { hi: 'Poised and decisive delivery with minimal hesitation.', mid: 'Good natural pace. A few hedging phrases softened your statements — speak with ownership.', lo: 'Frequent hedging ("maybe", "I guess"). Take a calm 1-second pause instead of filling silence.' }
    };

    const ACTIONS = {
        communication: { title: 'Lead with the headline', text: 'Start every answer with a crisp one-sentence summary, then unpack details. Keep responses between 60 and 90 seconds.' },
        structure: { title: 'Quantify your final results', text: 'End every project story with a tangible metric — percentage latency cut, team velocity gained, or delivery date met.' },
        technical: { title: 'Articulate the trade-offs', text: 'Whenever recommending a technology or design, explicitly mention what alternative was rejected and why.' },
        confidence: { title: 'Replace hedging with a deliberate pause', text: 'Swap phrases like "I think maybe..." for "My approach was...". A brief pause projects calm confidence.' },
        general: { title: 'Practise your weakest response out loud', text: 'Re-record your lowest-scoring question in Voice mode. Listening back builds conversational rhythm rapidly.' }
    };
    const TAGS = [['High priority', 'tag-high'], ['Next up', 'tag-med'], ['Quick win', 'tag-quick']];

    function buildActions(rubric) {
        if (existingEvaluation?.actions && Array.isArray(existingEvaluation.actions) && existingEvaluation.actions.length) {
            return existingEvaluation.actions;
        }
        const order = Object.entries(rubric).sort((a, b) => a[1] - b[1]).map(e => e[0]);
        const keys = [order[0], order[1], order[2] || 'general'];
        return keys.map((k, i) => ({ ...ACTIONS[k], key: k, tag: TAGS[i] }));
    }

    /* ───── Transparent, In-Depth Answer Feedback ───── */
    function answerVerdict(a) {
        const text = (a.a || '').trim();
        const w = count(text, RE.words);
        const stHits = (text.match(RE.star) || []);
        const techHits = (text.match(RE.tech) || []);
        const hedgeHits = (text.match(RE.hedge) || []);

        let strengths = [];
        let improvements = [];
        let band = 'mid';
        let label = 'Solid';

        if (a.mode === 'code') {
            const hasLogic = text.length > 30 && (text.includes('function') || text.includes('def') || text.includes('return') || text.includes('solve'));
            if (hasLogic) {
                strengths.push('Provided structured solution code.');
                band = 'hi';
                label = 'Good Code';
            } else {
                improvements.push('Code submission was brief or incomplete.');
                band = 'lo';
                label = 'Needs Work';
            }
            improvements.push('In technical interviews, state your Time & Space Complexity (Big-O) in comments.');
            return {
                c: 'band-' + band,
                l: label,
                strengths: strengths.join(' '),
                improvements: improvements.join(' '),
                t: `${strengths.join(' ')} ${improvements.join(' ')}`
            };
        }

        if (w < 20) {
            band = 'lo';
            label = 'Too Brief';
            improvements.push(`Answer was only ${w} words. Real interviewers expect 3–5 sentences covering context, actions, and results.`);
        } else if (w >= 50) {
            strengths.push(`Substantial response (${w} words) showing depth and willingness to elaborate.`);
        } else {
            strengths.push(`Direct, concise answer (${w} words).`);
        }

        if (stHits.length >= 2) {
            strengths.push(`Strong STAR framework detected with explicit problem-solving steps.`);
        } else {
            improvements.push('Organize answers with STAR: Situation → Task → Action → Result.');
        }

        if (techHits.length >= 2) {
            strengths.push(`Used precise technical keywords (${[...new Set(techHits.map(x => x.toLowerCase()))].slice(0, 3).join(', ')}).`);
        } else if (w >= 30) {
            improvements.push('Include specific tools, libraries, or architectural constraints.');
        }

        if (hedgeHits.length >= 2) {
            improvements.push(`Hedging detected (${hedgeHits[0]}). State achievements directly with ownership.`);
        }

        if (w >= 45 && stHits.length >= 1 && hedgeHits.length === 0) {
            band = 'hi';
            label = 'Strong';
        } else if (w < 22) {
            band = 'lo';
            label = 'Needs Depth';
        } else {
            band = 'mid';
            label = 'Solid';
        }

        const feedbackString = `${strengths.join(' ')} ${improvements.length ? '💡 Tip: ' + improvements.join(' ') : 'Keep this standard in actual interviews.'}`;

        return {
            c: 'band-' + band,
            l: label,
            strengths: strengths.join(' '),
            improvements: improvements.join(' '),
            t: feedbackString
        };
    }

    /* ───── Guaranteed Save to Supabase (All Tables) ───── */
    function setDbStatus(text, isError = false) {
        const badge = $('#dbStatusBadge');
        if (!badge) return;
        badge.innerHTML = (isError ? '✕ ' : '✓ ') + esc(text);
        badge.style.background = isError ? 'rgba(239,68,68,0.15)' : 'rgba(14,159,126,0.15)';
        badge.style.color = isError ? '#EF4444' : '#0E9F7E';
        badge.style.borderColor = isError ? 'rgba(239,68,68,0.3)' : 'rgba(14,159,126,0.3)';
    }

    async function saveEvaluationToSupabase(sessionId, R, actions, summary) {
        const client = await waitForSupabaseClient();
        if (!client || !window.isSupabaseConfigured()) {
            console.log('[MockMate] Supabase not configured — saved to local storage.');
            setDbStatus('Local Storage Only');
            return;
        }

        try {
            setDbStatus('Syncing to Supabase...');
            const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            let finalUserId = null;
            try {
                const { data: { session: authSession } } = await client.auth.getSession();
                if (authSession?.user?.id && UUID_RE.test(authSession.user.id)) {
                    finalUserId = authSession.user.id;
                } else if (session.userId && UUID_RE.test(session.userId)) {
                    finalUserId = session.userId;
                }
            } catch (_) {}

            // 1. Ensure parent session exists in interview_sessions
            const { data: existingSess, error: findSessErr } = await client
                .from('interview_sessions')
                .select('id')
                .eq('id', sessionId)
                .maybeSingle();

            if (!existingSess) {
                const sessionRecord = {
                    id: sessionId,
                    user_id: finalUserId,
                    role: session.role || 'Frontend Developer',
                    level: session.level || 'Mid-Level',
                    type: session.type || 'Technical',
                    persona: session.persona || 'Senior Interviewer',
                    session_length: Number(session.sessionLength) || 30,
                    voice: Boolean(session.voice),
                    duration_sec: Number(session.durationSec) || 0,
                    total: Number(session.total) || Math.max(session.answers?.length || 1, 1)
                };

                const { error: sessErr } = await client
                    .from('interview_sessions')
                    .insert(sessionRecord);

                if (sessErr) {
                    console.warn('[MockMate] interview_sessions insert warning:', sessErr.message);
                } else {
                    console.log('[MockMate] interview_sessions parent record created for:', sessionId);
                }
            }

            // 2. Ensure candidate answers are saved in session_answers
            if (session.answers && session.answers.length) {
                const { data: existingAns } = await client
                    .from('session_answers')
                    .select('id, question_index')
                    .eq('session_id', sessionId);

                const existingIdxs = new Set((existingAns || []).map(a => a.question_index));

                for (let i = 0; i < session.answers.length; i++) {
                    const qIndex = i + 1;
                    if (!existingIdxs.has(qIndex)) {
                        await client.from('session_answers').insert({
                            session_id: sessionId,
                            question_index: qIndex,
                            q: session.answers[i].q || `Question ${qIndex}`,
                            a: session.answers[i].a || '',
                            mode: session.answers[i].mode || 'text'
                        });
                    }
                }
            }

            // 3. Save evaluation into session_evaluations matching exact table schema
            const overallVal = Math.round(clamp(Number(R.overall), 0, 100));
            const commVal = Math.round(clamp(Number(R.rubric.communication), 0, 100));
            const structVal = Math.round(clamp(Number(R.rubric.structure), 0, 100));
            const techVal = Math.round(clamp(Number(R.rubric.technical), 0, 100));
            const confVal = R.rubric.confidence != null ? Math.round(clamp(Number(R.rubric.confidence), 0, 100)) : null;
            const clarVal = R.clarity != null ? Math.round(clamp(Number(R.clarity), 0, 100)) : Math.round(clamp(commVal * 0.55 + structVal * 0.45, 0, 100));

            const evalPayload = {
                session_id: sessionId,
                overall: overallVal,
                communication: commVal,
                structure: structVal,
                technical: techVal,
                confidence: confVal,
                clarity: clarVal,
                actions: Array.isArray(actions) ? actions : [],
                summary: String(summary || '')
            };

            const { data: existingEvalRow } = await client
                .from('session_evaluations')
                .select('id')
                .eq('session_id', sessionId)
                .maybeSingle();

            let evalErr = null;
            if (existingEvalRow) {
                const res = await client
                    .from('session_evaluations')
                    .update(evalPayload)
                    .eq('session_id', sessionId);
                evalErr = res.error;
            } else {
                const res = await client
                    .from('session_evaluations')
                    .insert(evalPayload);
                evalErr = res.error;
            }

            if (evalErr) {
                console.error('[MockMate] session_evaluations save error:', evalErr.message);
                setDbStatus('Sync Error: ' + evalErr.message, true);
            } else {
                console.log('[MockMate] session_evaluations successfully committed to Supabase for:', sessionId);
                setDbStatus('Database Saved ✓', false);
                toast('✓ Full evaluation saved to Supabase');
            }
        } catch (err) {
            console.error('[MockMate] Supabase write exception:', err);
            setDbStatus('Connection Error', true);
        }
    }

    /* ───── Sample Session Generator ───── */
    function sampleSession() {
        return {
            id: 's_' + Date.now().toString(36),
            createdAt: Date.now(),
            role: 'Frontend Developer',
            level: 'mid',
            type: 'technical',
            voice: true,
            durationSec: 840,
            total: 4,
            retryOf: null,
            answers: [
                { q: 'Walk me through the most complex project you have worked on recently.', mode: 'voice', a: 'I led the rebuild of our analytics dashboard in React. The situation was that customer load times were taking over 4 seconds. My task was to optimize the rendering pipeline. I implemented query caching, code-splitting, and virtualized tables. As a result, page load time dropped to 1.1 seconds and user churn decreased by 14%.' },
                { q: 'What was the hardest technical decision, and what trade-offs did you weigh?', mode: 'text', a: 'We had to decide between client-side state management with Zustand versus server cache with TanStack Query. The trade-off was that Zustand was simpler to integrate, but TanStack gave us automatic background refetching and garbage collection. We chose TanStack Query and reduced boilerplate by 35%.' },
                { q: 'How did you test it as it grew?', mode: 'voice', a: 'We set up Vitest for unit tests on our custom hooks and Playwright for critical end-to-end checkout paths in CI/CD.' },
                { q: 'Tell me about a time you disagreed with a teammate.', mode: 'text', a: 'A teammate proposed rewriting our form engine from scratch. I advocated for isolating the three most buggy forms first and benchmarking before any full rewrite. We agreed on a 2-day proof of concept, fixed the bottlenecks, and avoided a high-risk rewrite.' }
            ]
        };
    }

    /* ───── Calculate Scores & Trigger Save ───── */
    const R = scoreSession(session);
    const weakest = Object.entries(R.rubric).sort((a, b) => a[1] - b[1])[0][0];
    const actionItems = buildActions(R.rubric);
    const actionsDone = store.get('mm-actions-' + session.id, []);

    const qualitativeSummary = R.overall >= 75
        ? `Strong performance. Your strongest domain is ${RUBRIC[Object.entries(R.rubric).sort((a, b) => b[1] - a[1])[0][0]].label.toLowerCase()}. Prioritise ${RUBRIC[weakest].label.toLowerCase()} to gain maximum points.`
        : `Solid baseline. Focus on strengthening ${RUBRIC[weakest].label.toLowerCase()} using the 3 action items below.`;

    // Persist to Supabase database
    if (session.id) {
        await saveEvaluationToSupabase(session.id, R, actionItems, qualitativeSummary);
    }

    // Update local storage so dashboard has instant sync
    try {
        const list = store.get('mm-sessions', []);
        const enriched = {
            ...session,
            metrics: {
                overall: R.overall,
                communication: R.rubric.communication,
                structure: R.rubric.structure,
                technical: R.rubric.technical,
                confidence: R.rubric.confidence ?? null,
                clarity: R.clarity
            },
            actions: actionItems
        };
        const idx = list.findIndex(s => s.id === session.id);
        if (idx >= 0) list[idx] = enriched; else list.unshift(enriched);
        store.set('mm-sessions', list);
    } catch (_) { }

    const iconSvg = (k) => `<svg width="18" height="18" viewBox="0 0 16 16" fill="none">${RUBRIC[k].icon}</svg>`;
    const fmtDur = (s) => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
    const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

    function renderBadges() {
        const b = $('#modeBadge'), banner = $('#banner');
        const info = '<svg width="18" height="18" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.2" stroke="currentColor" stroke-width="1.6"/><path d="M8 7.3v3.4M8 5.1v.1" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
        let label = '', cls = '', msg = '';
        if (replay) { label = 'Replay'; cls = 'amber'; msg = 'Replay mode — read-only. Reviewing past session feedback.'; }
        else if (mini) { label = 'Retry round'; msg = 'Mini feedback for your retry round.'; }
        else if (isSample) { label = 'Sample'; cls = 'amber'; msg = 'Sample report displayed. Complete an interview to see your live recorded answers.'; }
        if (label) { b.hidden = false; b.textContent = label; b.className = 'fb-mode-badge ' + cls; }
        if (msg) { banner.hidden = false; banner.className = 'fb-banner ' + cls; banner.innerHTML = info + '<span>' + esc(msg) + '</span>'; }
        document.body.classList.toggle('is-mini', mini);
    }

    function renderHero() {
        const answeredN = (session.answers || []).filter(a => a.a && a.a.trim()).length;
        const chips = [
            ['<circle cx="8" cy="8" r="6.2" stroke="currentColor" stroke-width="1.6"/><path d="M8 4.6V8l2.2 1.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>', fmtDur(session.durationSec || 0)],
            ['<path d="M3 4.5h10v6H8l-3 2.5v-2.5H3z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>', `${answeredN} of ${session.total || answeredN} answered`],
            ['<rect x="2.5" y="3" width="11" height="10.5" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M2.5 6.5h11" stroke="currentColor" stroke-width="1.5"/>', fmtDate(session.createdAt)]
        ];
        if (session.level) chips.unshift(['<path d="M3 12V8m5 4V4m5 8V6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>', titleCase(session.level)]);
        if (session.type) chips.unshift(['<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>', titleCase(session.type)]);
        if (session.voice) chips.push(['<rect x="6" y="1.8" width="4" height="8" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 7.8a4.5 4.5 0 0 0 9 0" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>', 'Voice used']);

        let delta = '';
        if (mini && original) {
            const d = R.overall - scoreSession(original).overall;
            delta = `<span class="fb-delta ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d)} pts vs previous attempt</span>`;
        }

        $('#hero').innerHTML = `
            <div>
                <span class="fb-eyebrow">${mini ? 'Mini feedback' : 'Interview feedback'}</span>
                <h1>${esc(session.role || 'Interview')} <span>${esc(verdictOf(R.overall))}</span></h1>
                <p class="fb-summary">${esc(qualitativeSummary)}</p>
                ${delta}
                <div class="fb-meta">${chips.map(c => `<span><svg width="14" height="14" viewBox="0 0 16 16" fill="none">${c[0]}</svg>${esc(c[1])}</span>`).join('')}</div>
            </div>
            <div class="fb-score" aria-label="Overall score ${R.overall} out of 100">
                <svg width="190" height="190" viewBox="0 0 190 190"><circle class="track" cx="95" cy="95" r="85" fill="none" stroke-width="12"/><circle class="fill" id="ringFill" cx="95" cy="95" r="85" fill="none" stroke-width="12"/></svg>
                <div class="fb-score-in"><b id="scoreNum">0</b><small>Overall</small></div>
            </div>`;

        requestAnimationFrame(() => requestAnimationFrame(() => {
            const ring = $('#ringFill');
            if (ring) ring.style.strokeDashoffset = String(534 - 534 * (R.overall / 100));
        }));
        countUp($('#scoreNum'), R.overall, 1400);
    }

    function countUp(el, to, ms) {
        if (!el) return;
        const t0 = performance.now();
        (function f(t) {
            const p = Math.min(1, (t - t0) / ms);
            el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
            if (p < 1) requestAnimationFrame(f);
        })(t0);
    }

    function renderRubric() {
        const keys = Object.keys(R.rubric);
        const box = $('#rubric');
        box.className = 'fb-rubric' + (keys.length === 3 ? ' three' : '');
        box.innerHTML = keys.map((k, i) => {
            const v = R.rubric[k], b = bandOf(v);
            return `<article class="glass fb-rcard" style="--i:${i}">
                <div class="fb-rtop"><span class="fb-ricon">${iconSvg(k)}</span><span class="fb-band band-${b}">${BAND_LABEL[b]}</span></div>
                <div class="fb-rlabel">${RUBRIC[k].label}</div>
                <div class="fb-rscore"><b>${v}</b><small>/ 100</small></div>
                <div class="fb-bar"><i class="${b === 'hi' ? '' : b}" data-w="${v}"></i></div>
                <p class="fb-rtext">${esc(INSIGHT[k][b])}</p>
            </article>`;
        }).join('');
        setTimeout(() => $$('.fb-bar i', box).forEach(i => { i.style.width = i.dataset.w + '%'; }), 320);
        $('#rubricNote').textContent = session.voice ? '4 skills evaluated' : '3 skills evaluated';
        if (!session.voice) {
            box.insertAdjacentHTML('afterend', '<div class="fb-rnote" id="confNote">Confidence is scored when answering in <b>Voice mode</b> — try it in your next interview to unlock this metric.</div>');
        }
    }

    function renderActions() {
        const items = actionItems;
        const check = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="m3 8.5 3.2 3.2L13 4.8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        $('#actions').innerHTML = items.map((a, i) => {
            const done = actionsDone.includes(a.key);
            return `<li class="glass fb-action ${done ? 'done' : ''}" style="--i:${i}" data-key="${a.key}">
                <button class="fb-check ${done ? 'done' : ''}" ${replay ? 'disabled' : ''} aria-label="Mark action ${i + 1} done"><span>${i + 1}</span>${check}</button>
                <div><h4>${esc(a.title)} <span class="fb-tag ${a.tag[1]}">${a.tag[0]}</span></h4><p>${esc(a.text)}</p></div>
            </li>`;
        }).join('');

        if (!replay) {
            $$('.fb-check').forEach(btn => btn.addEventListener('click', () => {
                const li = btn.closest('.fb-action'), key = li.dataset.key;
                const on = !btn.classList.contains('done');
                btn.classList.toggle('done', on);
                li.classList.toggle('done', on);
                const set = new Set(store.get('mm-actions-' + session.id, []));
                on ? set.add(key) : set.delete(key);
                store.set('mm-actions-' + session.id, [...set]);
            }));
        }
    }

    function renderBreakdown() {
        const list = (session.answers || []).filter(a => a.a && a.a.trim());
        $('#breakdownNote').textContent = `${list.length} answer${list.length === 1 ? '' : 's'} recorded & reviewed`;
        if (!list.length) {
            $('#breakdown').innerHTML = '<div class="fb-rnote">No answers were recorded in this session. Start a new interview to see a full question breakdown.</div>';
            return;
        }

        $('#breakdown').innerHTML = list.map((a, i) => {
            const v = answerVerdict(a);
            const modeLabel = titleCase(a.mode || 'text');
            const wordCount = (a.a.match(RE.words) || []).length;
            const metaInfo = a.mode === 'code' ? 'Code solution' : `${wordCount} words`;

            return `<details class="glass fb-q" style="--i:${i}" ${i === 0 ? 'open' : ''}>
                <summary>
                    <span class="fb-qn">${i + 1}</span>
                    <span class="fb-qt">${esc(a.q)}</span>
                    <span class="fb-band ${v.c}">${v.l}</span>
                </summary>
                <div class="fb-qbody">
                    <h5>Your answer · ${esc(modeLabel)} (${metaInfo})</h5>
                    <p>${esc(a.a)}</p>
                    <h5>Interviewer's Assessment & Feedback</h5>
                    <p class="fb-fb">${esc(v.t)}</p>
                </div>
            </details>`;
        }).join('');
    }

    /* ───── Retry Card ───── */
    function setupRetry() {
        const card = $('#retryCard'), btn = $('#retryBtn'), countEl = $('#retryCount'), hint = $('#retryHint');
        $('#retryFocus').textContent = `Focus: ${RUBRIC[weakest].label} (lowest score: ${R.rubric[weakest]}/100)`;
        if (mini) { card.hidden = true; return; }
        let n = 1;
        const ind = $('#retryInd');
        const moveInd = () => {
            const a = $('button.active', countEl);
            if (a) {
                ind.style.setProperty('--ix', a.offsetLeft + 'px');
                ind.style.setProperty('--iw', a.offsetWidth + 'px');
            }
        };
        $$('button', countEl).forEach(b => b.addEventListener('click', () => {
            n = +b.dataset.n;
            $$('button', countEl).forEach(x => x.classList.toggle('active', x === b));
            moveInd();
        }));
        setTimeout(moveInd, 60);

        if (replay) {
            btn.classList.add('is-off');
            btn.disabled = true;
            countEl.classList.add('off');
            $('#retryLabel').textContent = 'Retry unavailable in replay';
            hint.textContent = 'Replay is read-only. Start a new practice round from the Dashboard.';
            return;
        }

        btn.addEventListener('click', () => {
            $('#overlayTitle').textContent = `Generating ${n} targeted question${n > 1 ? 's' : ''}…`;
            $('#overlay').classList.add('show');
            const q = new URLSearchParams({
                retry: '1',
                count: String(n),
                from: session.id,
                weak: weakest,
                role: session.role || '',
                level: session.level || '',
                type: session.type || ''
            });
            setTimeout(() => { location.href = 'interview.html?' + q.toString(); }, 1400);
        });
    }

    /* ───── Unlocked Full-Interview Professional PDF Export ───── */
    function setupExport() {
        const btn = $('#exportBtn'), wrap = $('#exportWrap'), hint = $('#exportHint');
        // Unlocked for all users (free tier included)
        btn.classList.remove('locked', 'is-off');
        btn.removeAttribute('aria-disabled');
        wrap.removeAttribute('data-tip');
        $('#exportLabel').textContent = 'Download Full PDF';
        hint.textContent = 'Free instant export: complete interview transcript, rubric scores, and question breakdown.';

        btn.addEventListener('click', () => exportPdf(btn));
    }

    async function exportPdf(btn) {
        if (btn.classList.contains('busy')) return;
        btn.classList.add('busy');
        $('#exportLabel').textContent = 'Generating PDF…';
        try {
            const blob = await buildPdfLocally();
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `mockmate-report-${(session.role || 'interview').toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 4000);
            toast('✓ Professional PDF report downloaded');
        } catch (ex) {
            console.error('PDF error:', ex);
            toast('Could not generate PDF: ' + ex.message);
        }
        btn.classList.remove('busy');
        $('#exportLabel').textContent = 'Download Full PDF';
    }

    function loadScript(src) {
        return new Promise((res, rej) => {
            const s = document.createElement('script');
            s.src = src;
            s.onload = res;
            s.onerror = () => rej(new Error('PDF library failed to load'));
            document.head.appendChild(s);
        });
    }

    /* ───── Executive Professional PDF Generator ───── */
    async function buildPdfLocally() {
        if (!window.jspdf && !window.jsPDF) {
            await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
        }
        const { jsPDF } = window.jspdf || window;
        const doc = new jsPDF({ unit: 'pt', format: 'a4' });

        const W = 595.28;
        const H = 841.89;
        const M = 44;
        const contentW = W - M * 2;
        let y = 0;
        let pageNum = 1;

        // Page break controller
        const checkPageBreak = (neededHeight) => {
            if (y + neededHeight > H - 54) {
                drawFooter();
                doc.addPage();
                pageNum++;
                drawHeaderStrip();
                y = 52;
            }
        };

        const drawHeaderStrip = () => {
            doc.setFillColor(14, 159, 126); // Brand Emerald #0E9F7E
            doc.rect(0, 0, W, 8, 'F');
        };

        const drawFooter = () => {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(148, 163, 184); // #94A3B8
            doc.text('MockMate AI — Candidate Performance & Evaluation Report', M, H - 24);
            doc.text(`Page ${pageNum}`, W - M, H - 24, { align: 'right' });
            doc.setDrawColor(226, 232, 240);
            doc.setLineWidth(0.5);
            doc.line(M, H - 34, W - M, H - 34);
        };

        // First page top bar
        drawHeaderStrip();
        y = 44;

        // Brand Banner
        doc.setFillColor(6, 78, 59); // Deep Forest #064E3B
        doc.roundedRect(M, y, contentW, 56, 8, 8, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(18);
        doc.setTextColor(255, 255, 255);
        doc.text('MockMate AI', M + 18, y + 26);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.setTextColor(167, 243, 208); // Emerald 200
        doc.text('INTERVIEW EVALUATION & PERFORMANCE TRANSCRIPT', M + 18, y + 42);

        // Score badge on header banner
        doc.setFillColor(52, 211, 153); // #34D399
        doc.roundedRect(W - M - 110, y + 12, 94, 32, 6, 6, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.setTextColor(6, 78, 59);
        doc.text(`${R.overall} / 100`, W - M - 63, y + 32, { align: 'center' });

        y += 72;

        // Session Details Card
        doc.setFillColor(248, 250, 252); // #F8FAFC
        doc.setDrawColor(226, 232, 240); // #E2E8F0
        doc.setLineWidth(1);
        doc.roundedRect(M, y, contentW, 58, 6, 6, 'FD');

        const answeredCount = (session.answers || []).filter(a => a.a && a.a.trim()).length;
        const durText = `${Math.floor((session.durationSec || 0) / 60)}m ${String((session.durationSec || 0) % 60).padStart(2, '0')}s`;

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text(`Target Role: ${session.role || 'General Interview'}`, M + 14, y + 20);
        doc.text(`Experience Level: ${titleCase(session.level || 'Mid-Level')}`, M + 14, y + 42);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(100, 116, 139);
        doc.text(`Format: ${titleCase(session.type || 'Technical')}`, M + 240, y + 20);
        doc.text(`Duration: ${durText} (${answeredCount} questions)`, M + 240, y + 42);

        doc.text(`Date: ${fmtDate(session.createdAt)}`, W - M - 14, y + 20, { align: 'right' });
        doc.text(`Verdict: ${verdictOf(R.overall)}`, W - M - 14, y + 42, { align: 'right' });

        y += 74;

        // Section: Executive Assessment
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text('1. Performance Rubric Assessment', M, y);
        y += 14;

        // Rubric Table
        const rubricKeys = Object.keys(R.rubric);
        rubricKeys.forEach(k => {
            const scoreVal = R.rubric[k];
            const label = RUBRIC[k].label;
            const b = bandOf(scoreVal);

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            doc.setTextColor(30, 41, 59);
            doc.text(label, M, y + 10);

            doc.text(`${scoreVal} / 100 (${BAND_LABEL[b]})`, W - M, y + 10, { align: 'right' });

            // Bar background
            doc.setFillColor(241, 245, 249);
            doc.roundedRect(M, y + 15, contentW, 6, 3, 3, 'F');

            // Bar fill
            if (scoreVal >= 80) doc.setFillColor(14, 159, 126);
            else if (scoreVal >= 65) doc.setFillColor(71, 85, 105);
            else doc.setFillColor(194, 87, 26);

            doc.roundedRect(M, y + 15, (contentW * scoreVal) / 100, 6, 3, 3, 'F');

            y += 32;
        });

        // Summary Note
        doc.setFillColor(240, 253, 250); // #F0FDFA
        doc.setDrawColor(153, 246, 228);
        doc.roundedRect(M, y, contentW, 36, 6, 6, 'FD');
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9);
        doc.setTextColor(15, 118, 110);
        const splitSummary = doc.splitTextToSize(qualitativeSummary, contentW - 24);
        doc.text(splitSummary, M + 12, y + 18);

        y += 50;

        // Section: Action Items
        checkPageBreak(120);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text('2. Recommended Action Items', M, y);
        y += 16;

        actionItems.forEach((a, idx) => {
            checkPageBreak(38);
            doc.setFillColor(248, 250, 252);
            doc.setDrawColor(226, 232, 240);
            doc.roundedRect(M, y, contentW, 32, 4, 4, 'FD');

            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            doc.setTextColor(15, 23, 42);
            doc.text(`${idx + 1}. ${a.title} [${a.tag[0]}]`, M + 10, y + 13);

            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(71, 85, 105);
            const lines = doc.splitTextToSize(a.text, contentW - 20);
            doc.text(lines[0] || '', M + 10, y + 25);

            y += 38;
        });

        y += 16;

        // Section: Full Question Breakdown
        checkPageBreak(120);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text('3. Detailed Question-by-Question Transcript & Feedback', M, y);
        y += 18;

        const validAnswers = (session.answers || []).filter(a => a.a && a.a.trim());

        validAnswers.forEach((a, i) => {
            const v = answerVerdict(a);
            const modeName = titleCase(a.mode || 'text');

            // Measure question text
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            const qLines = doc.splitTextToSize(`Q${i + 1}: ${a.q}`, contentW - 20);

            // Measure answer text
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            const ansLines = doc.splitTextToSize(`Candidate Response (${modeName}): ${a.a}`, contentW - 20);

            // Measure feedback text
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(8.5);
            const fbLines = doc.splitTextToSize(`Feedback: ${v.t}`, contentW - 20);

            const cardH = (qLines.length * 12) + (ansLines.length * 11) + (fbLines.length * 11) + 32;

            checkPageBreak(cardH + 12);

            // Card background
            doc.setFillColor(255, 255, 255);
            doc.setDrawColor(203, 213, 225); // #CBD5E1
            doc.roundedRect(M, y, contentW, cardH, 6, 6, 'FD');

            let cy = y + 14;

            // Question prompt
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            doc.setTextColor(15, 23, 42);
            doc.text(qLines, M + 10, cy);
            cy += qLines.length * 12 + 4;

            // Candidate Answer
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(51, 65, 85);
            doc.text(ansLines, M + 10, cy);
            cy += ansLines.length * 11 + 6;

            // Feedback & assessment
            doc.setFont('helvetica', 'italic');
            doc.setFontSize(8.5);
            doc.setTextColor(14, 159, 126); // Emerald highlight
            doc.text(fbLines, M + 10, cy);

            y += cardH + 12;
        });

        // Final footer
        drawFooter();

        return doc.output('blob');
    }

    function setupBackLinks() {
        if (mini && original) {
            const back = $('#backSide');
            back.insertAdjacentHTML('beforebegin', `<a href="feedback.html?session=${encodeURIComponent(original.id)}" class="fb-btn fb-btn-primary fb-block">See full report</a>`);
        }
    }

    /* ───── Progress Bridge ───── */
    function renderProgressBridge() {
        const host = $('#feedbackTrendChart'), countdown = $('#dashboardCountdown'), cta = $('#continueDashboard');
        if (!host || !cta) return;
        const history = sessions
            .filter(s => s && Array.isArray(s.answers) && s.id !== session.id)
            .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
            .slice(-4);

        const points = [...history.map(s => ({ label: fmtDate(s.createdAt), score: (s.metrics && s.metrics.overall) || scoreSession(s).overall })), { label: 'This session', score: R.overall }];

        if (points.length < 2) {
            host.innerHTML = '<span>Your current score is <b>' + R.overall + '/100</b>. Complete another session to compare progress.</span>';
        } else {
            const w = 420, h = 100, pad = 15;
            const x = i => pad + i * (w - pad * 2) / (points.length - 1);
            const y = v => h - pad - (v / 100) * (h - pad * 2);
            const line = points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.score).toFixed(1)).join(' ');
            host.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="Session score trend">'
                + '<line x1="' + pad + '" y1="' + y(50) + '" x2="' + (w - pad) + '" y2="' + y(50) + '" stroke="#0e9f7e" stroke-opacity=".18" stroke-dasharray="3 5"/>'
                + '<path d="' + line + '" fill="none" stroke="#0e9f7e" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
                + points.map((p, i) => '<circle cx="' + x(i) + '" cy="' + y(p.score) + '" r="4" fill="#34d399"><title>' + esc(p.label) + ': ' + p.score + '/100</title></circle>').join('')
                + '</svg>';
        }

        if (replay || mini || isSample) {
            countdown.textContent = 'Review your report, then open your dashboard.';
            return;
        }

        let seconds = 45;
        countdown.textContent = 'Opening dashboard in ' + seconds + 's';
        const timer = setInterval(() => {
            seconds -= 1;
            if (seconds <= 0) { clearInterval(timer); location.href = 'dashboard.html'; return; }
            countdown.textContent = 'Opening dashboard in ' + seconds + 's';
        }, 1000);

        cta.addEventListener('click', () => clearInterval(timer));
        $('#report').addEventListener('pointerdown', (event) => {
            if (!event.target.closest('#continueDashboard')) {
                clearInterval(timer);
                countdown.textContent = 'Auto-redirect paused — use the dashboard button when ready.';
            }
        }, { once: true });
    }

    /* ───── Boot & Reveal ───── */
    renderBadges();
    setTimeout(() => {
        $('#loading').hidden = true;
        $('#report').hidden = false;
        renderHero();
        renderRubric();
        renderActions();
        renderBreakdown();
        setupRetry();
        setupExport();
        setupBackLinks();
        renderProgressBridge();
    }, 600);
});
