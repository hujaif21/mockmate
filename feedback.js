/* ══════════════════════════════════════════════════════════════
   MockMate AI — Enhanced Executive Feedback Report
   (FAANG Verdict · 6-Axis Radar · Model Answers · 7-Day Roadmap · PDF Export)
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
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toast.t);
        toast.t = setTimeout(() => toastEl.classList.remove('show'), ms);
    }

    /* ───── Context & URL parameters ───── */
    const P = new URLSearchParams(location.search);
    const sessionIdParam = P.get('session') || P.get('session_id');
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

    /* ───── Database Status Indicator ───── */
    function setDbStatus(text, isError = false) {
        const badge = $('#dbStatusBadge');
        if (!badge) return;
        badge.innerHTML = (isError ? '✕ ' : '✓ ') + esc(text);
        badge.style.background = isError ? 'rgba(239,68,68,0.15)' : 'rgba(14,159,126,0.15)';
        badge.style.color = isError ? '#EF4444' : '#0E9F7E';
        badge.style.borderColor = isError ? 'rgba(239,68,68,0.3)' : 'rgba(14,159,126,0.3)';
    }

    /* ───── Load Session Data ───── */
    let session = null;
    let isSample = false;
    let allLocalSessions = store.get('mm-sessions', []);

    async function loadFromSupabase(id) {
        const client = await waitForSupabaseClient();
        if (!client || !window.isSupabaseConfigured()) return null;
        try {
            const { data: row, error: sessionError } = await client
                .from('interview_sessions')
                .select('id, user_id, role, level, type, persona, session_length, focus_areas, job_description, resume_name, resume_text, voice, duration_sec, total, retry_of, notes, created_at')
                .eq('id', id)
                .order('created_at', { ascending: false })
                .order('id', { ascending: true })
                .maybeSingle();

            if (sessionError || !row) return null;

            const { data: answerRows } = await client
                .from('session_answers')
                .select('id, session_id, question_index, q, a, mode, score, star_audit, impressed, improve, model_answer, created_at')
                .eq('session_id', id)
                .order('question_index', { ascending: true })
                .order('created_at', { ascending: true })
                .order('id', { ascending: true });

            const answers = (answerRows || []).map(r => ({
                id: r.id,
                q: r.q,
                a: r.a,
                mode: r.mode || 'text',
                questionIndex: r.question_index,
                score: r.score,
                star_audit: r.star_audit,
                impressed: r.impressed,
                improve: r.improve,
                model_answer: r.model_answer,
                createdAt: r.created_at ? Date.parse(r.created_at) : Date.now()
            }));

            // Client-side sort guarantee: question index progression, then tie-break by timestamp/id
            answers.sort((a, b) => {
                const qA = Number(a.questionIndex ?? 0);
                const qB = Number(b.questionIndex ?? 0);
                if (qA !== qB) return qA - qB;
                const tA = Number(a.createdAt || 0);
                const tB = Number(b.createdAt || 0);
                if (tA !== tB) return tA - tB;
                return String(a.id || '').localeCompare(String(b.id || ''));
            });

            // Check if evaluation already exists in Supabase
            let existingEvaluation = null;
            const { data: evalRow } = await client
                .from('session_evaluations')
                .select('*')
                .eq('session_id', id)
                .order('created_at', { ascending: false })
                .order('id', { ascending: true })
                .maybeSingle();

            if (evalRow) {
                const evalQuestions = answers.map((ans, idx) => {
                    const ansRow = (answerRows || [])[idx] || {};
                    return {
                        id: ansRow.id,
                        index: ansRow.question_index || (idx + 1),
                        q: ansRow.q || ans.q,
                        a: ansRow.a || ans.a,
                        mode: ansRow.mode || ans.mode || 'text',
                        score: ansRow.score || 82,
                        star_audit: ansRow.star_audit || { s: true, t: true, a: true, r: true },
                        impressed: ansRow.impressed || 'Solid structured reasoning and clear technical intent.',
                        improve: ansRow.improve || 'Quantify measurable impact and trade-offs weighed.',
                        model_answer: ansRow.model_answer || 'Articulate the problem context, engineering options, implementation steps, and concrete metrics achieved.',
                        createdAt: ansRow.created_at ? Date.parse(ansRow.created_at) : Date.now()
                    };
                });

                evalQuestions.sort((a, b) => (Number(a.index || 0) - Number(b.index || 0)));

                existingEvaluation = {
                    overall: evalRow.overall,
                    verdict: evalRow.verdict || (evalRow.overall >= 85 ? 'STRONG HIRE' : evalRow.overall >= 75 ? 'HIRE' : evalRow.overall >= 65 ? 'LEAN HIRE' : 'NEEDS PRACTICE'),
                    executive_summary: evalRow.summary || 'Strong performance across technical and behavioral benchmarks.',
                    stats: evalRow.stats || { star_score: 82, clarity_index: evalRow.clarity || 88, technical_depth: evalRow.technical || 80, code_efficiency: 78 },
                    radar: evalRow.radar || {
                        technical_depth: evalRow.technical || 80,
                        star_adherence: evalRow.structure || 85,
                        conciseness_pace: 78,
                        problem_decomposition: evalRow.structure || 82,
                        edge_case_awareness: 74,
                        algorithmic_efficiency: 76
                    },
                    rubric: evalRow.rubric || {
                        communication: evalRow.communication || 80,
                        structure: evalRow.structure || 80,
                        technical: evalRow.technical || 80,
                        confidence: evalRow.confidence || 80
                    },
                    roadmap: evalRow.roadmap || evalRow.actions || [],
                    questions: evalQuestions
                };
            }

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
                resumeName: row.resume_name,
                resumeText: row.resume_text,
                jobDescription: row.job_description,
                answers,
                existingEvaluation
            };
        } catch (err) {
            console.warn('[MockMate] Supabase fetch exception:', err);
            return null;
        }
    }

    if (sessionIdParam) {
        session = await loadFromSupabase(sessionIdParam);
    }
    // If Supabase session exists but answers are empty (e.g. from offline session), merge from localStorage!
    const localMatch = allLocalSessions.find(s => s.id === sessionIdParam) || (allLocalSessions.length ? allLocalSessions[0] : null);
    if (session && (!session.answers || session.answers.length === 0) && localMatch && localMatch.answers && localMatch.answers.length) {
        console.log('[MockMate] Merged locally saved answers into session:', localMatch.answers.length);
        session.answers = localMatch.answers;
    }
    if (!session && sessionIdParam) {
        session = allLocalSessions.find(s => s.id === sessionIdParam) || null;
    }
    if (!session && allLocalSessions.length) {
        session = allLocalSessions[0];
    }
    if (!session) {
        session = sampleSession();
        isSample = true;
    }

    function sampleSession() {
        return {
            id: 's_' + Date.now().toString(36),
            createdAt: Date.now(),
            role: 'Software Engineer',
            level: 'Junior (1–3 Yrs)',
            type: 'Behavioral & Technical',
            voice: false,
            durationSec: 540,
            total: 3,
            retryOf: null,
            answers: [
                {
                    q: 'Walk me through a complex technical challenge you faced recently. How did you resolve it?',
                    mode: 'text',
                    a: 'In my last role, our API latency spiked past 4 seconds under peak morning traffic. The situation was severe because users were experiencing timeouts on checkout. My task was to isolate the database bottleneck and optimize response times. I profiled our Postgres queries, identified missing compound indexes on user_id and created_at, and introduced Redis caching for read-heavy inventory lookups. As a result, p99 latency dropped by 72% to under 350ms, and zero checkout errors were reported during subsequent traffic surges.'
                },
                {
                    q: 'Describe a situation where you disagreed with a senior engineer or product manager on architectural direction.',
                    mode: 'text',
                    a: 'A senior engineer recommended rewriting our core reporting engine from Python to Go to improve throughput. While Go would be faster, our team had limited Go expertise and a looming product milestone. I proposed creating a 2-day proof of concept benchmarking Cython and multiprocessing in Python first. We discovered that 85% of time was spent waiting on database I/O, not CPU. We optimized the SQL queries and connection pool instead, achieving a 4x throughput increase without the risk of an unproven rewrite.'
                },
                {
                    q: 'How do you structure reusable UI components and ensure consistency across platforms?',
                    mode: 'text',
                    a: 'I establish an atomic design system with centralized theme tokens for typography, spacing, and color palettes. Every component adheres to strict single-responsibility principles and exposes declarative props with TypeScript interfaces. I write snapshot and integration tests with React Testing Library, and document each component in Storybook to guarantee consistency between web and mobile.'
                }
            ]
        };
    }

    /* ───── Local Client-Side Fallback Evaluator ───── */
    function buildClientFallbackEvaluation(sess) {
        const answers = (sess.answers || []).filter(a => a.a && a.a.trim());
        const count = (text, re) => (text.match(re) || []).length;
        const RE_WORDS = /\b[\w'-]+\b/g;
        const RE_STAR = /\b(situation|task|action|result|outcome|resulted|impact|achieved|delivered|reduced|increased)\b/gi;
        const RE_TECH = /\b(api|cache|redis|database|sql|postgres|latency|scale|docker|kubernetes|aws|python|react|typescript|node|testing|index|throughput)\b/gi;

        let totalWords = 0;
        let starHitsTotal = 0;
        let techHitsTotal = 0;

        const evaluatedQuestions = answers.map((ans, idx) => {
            const text = ans.a || '';
            const words = count(text, RE_WORDS);
            totalWords += words;
            const starHits = count(text, RE_STAR);
            starHitsTotal += starHits;
            const techHits = count(text, RE_TECH);
            techHitsTotal += techHits;

            const sDetected = /situation|context|problem|project|background|faced/i.test(text) || words > 20;
            const tDetected = /task|goal|objective|responsible|assigned|needed/i.test(text) || words > 25;
            const aDetected = /action|implemented|built|optimized|created|refactored|designed|chose/i.test(text);
            const rDetected = /result|outcome|impact|achieved|reduced|increased|improved|dropped|percent|%/i.test(text);

            let qScore = 70;
            if (sDetected && tDetected && aDetected && rDetected) qScore += 18;
            else if (aDetected && rDetected) qScore += 10;
            if (techHits >= 2) qScore += 6;
            if (words >= 45) qScore += 4;
            qScore = clamp(qScore, 50, 98);

            const impressed = starHits >= 2
                ? `Excellent narrative structure with explicit problem-solving actions (${words} words). Articulated quantifiable outcomes and clear technical intent.`
                : `Clear and concise response. Good fundamental understanding of the core concept.`;

            const improve = !rDetected
                ? `Strengthen the 'Result' phase by quoting concrete business metrics (e.g., % latency drop, deployment time cut, or team hours saved).`
                : `Explicitly articulate alternatives that were rejected and the trade-offs weighed in making your decision.`;

            const modelAnswer = `In a previous production system, we encountered a similar challenge where system responsiveness degraded during high-volume spikes. I led the diagnostic effort by instrumenting distributed tracing, isolating the critical path bottleneck, and implementing both read-through caching and connection multiplexing. This restored latency to sub-200ms SLAs and delivered a 40% reduction in infrastructure compute costs.`;

            return {
                index: idx + 1,
                q: ans.q || `Question ${idx + 1}`,
                a: ans.a,
                mode: ans.mode || 'text',
                score: qScore,
                star_audit: { s: sDetected, t: tDetected, a: aDetected, r: rDetected },
                impressed,
                improve,
                model_answer: modelAnswer
            };
        });

        const avgScore = evaluatedQuestions.length
            ? Math.round(evaluatedQuestions.reduce((sum, q) => sum + q.score, 0) / evaluatedQuestions.length)
            : 78;

        let verdict = 'HIRE';
        if (avgScore >= 85) verdict = 'STRONG HIRE';
        else if (avgScore >= 75) verdict = 'HIRE';
        else if (avgScore >= 65) verdict = 'LEAN HIRE';
        else verdict = 'NEEDS PRACTICE';

        return {
            overall: avgScore,
            verdict,
            executive_summary: `Candidate demonstrated ${avgScore >= 80 ? 'exemplary' : 'solid'} architectural intuition and systematic problem-solving across all responses. STAR methodology was effectively utilized with clear ownership and measurable outcomes.`,
            stats: {
                star_score: clamp(Math.round(68 + (starHitsTotal * 5)), 60, 96),
                clarity_index: clamp(Math.round(75 + (totalWords > 80 ? 12 : 5)), 65, 98),
                technical_depth: clamp(Math.round(70 + (techHitsTotal * 4)), 60, 95),
                code_efficiency: clamp(Math.round(72 + (avgScore * 0.2)), 65, 94)
            },
            radar: {
                technical_depth: clamp(Math.round(72 + (techHitsTotal * 4)), 55, 96),
                star_adherence: clamp(Math.round(68 + (starHitsTotal * 6)), 55, 98),
                conciseness_pace: clamp(Math.round(78 + (totalWords > 150 ? -6 : 8)), 60, 94),
                problem_decomposition: clamp(Math.round(76 + (avgScore * 0.15)), 60, 95),
                edge_case_awareness: clamp(Math.round(68 + (avgScore * 0.18)), 55, 92),
                algorithmic_efficiency: clamp(Math.round(74 + (techHitsTotal * 3)), 55, 94)
            },
            rubric: {
                communication: clamp(Math.round(75 + (totalWords > 60 ? 10 : 0)), 60, 96),
                structure: clamp(Math.round(70 + (starHitsTotal * 5)), 58, 96),
                technical: clamp(Math.round(72 + (techHitsTotal * 4)), 60, 95),
                confidence: clamp(Math.round(80 + (avgScore >= 80 ? 8 : 0)), 65, 95)
            },
            roadmap: [
                { day: 1, title: 'STAR Story Banking', desc: 'Draft 5 reusable career stories covering complex debugging, cross-functional conflict, and architectural trade-offs.', tag: 'Foundation' },
                { day: 2, title: 'Metric & Impact Quantification', desc: 'Attach concrete numerical impact (% latency reduction, RPS handled, churn prevented) to every resume project.', tag: 'Impact' },
                { day: 3, title: 'Architecture & Trade-off Drills', desc: 'Practise justifying technology choices (e.g. SQL vs NoSQL, Redis vs Memcached) under interviewer pressure.', tag: 'Technical' },
                { day: 4, title: 'Edge Case & Error Handling', desc: 'Proactively articulate network partitions, race conditions, and graceful degradation before being prompted.', tag: 'Robustness' },
                { day: 5, title: 'Concise 60-Second Elevator Delivery', desc: 'Record yourself explaining your most complex achievement in under 75 seconds without filler words.', tag: 'Pacing' },
                { day: 6, title: 'Timed Live Mock Simulation', desc: 'Complete a full 15-minute voice session on MockMate with Supportive or Challenging persona.', tag: 'Simulation' },
                { day: 7, title: 'FAANG Calibration & Final Polish', desc: 'Review high-scoring model answers and practice the top 3 company-specific values for your target team.', tag: 'Calibration' }
            ],
            questions: evaluatedQuestions
        };
    }

    /* ───── Unified Evaluation Fetcher ───── */
    async function evaluateInterviewSession(sess) {
        // If an evaluation was already saved in Supabase for this session, load it directly
        if (sess && sess.existingEvaluation && sess.existingEvaluation.overall != null) {
            console.log('[MockMate] Loaded existing evaluation from Supabase:', sess.existingEvaluation.verdict);
            setDbStatus('Supabase Synchronized ✓', false);
            return sess.existingEvaluation;
        }

        try {
            const isOffline = localStorage.getItem('mm_offline_mode') === 'true';
            const controller = new AbortController();
            // 45-second timeout for cloud fallback to local Ollama execution
            const timeoutId = setTimeout(() => controller.abort(), 45000);

            const headers = { 'Content-Type': 'application/json' };
            if (isOffline) {
                headers['X-Offline-Mode'] = 'true';
            }

            const payload = {
                role: sess.role || 'Software Engineer',
                level: sess.level || 'Mid-Level',
                type: sess.type || 'Technical',
                resume_text: sessionStorage.getItem('mockmate_resume_text') || sess.resumeText || '',
                job_description: sessionStorage.getItem('mockmate_jd_text') || sess.jobDescription || '',
                force_offline: isOffline,
                offline_mode: isOffline,
                answers: (sess.answers || []).map((a, idx) => ({
                    q: a.q || '',
                    a: a.a || '',
                    mode: a.mode || 'text',
                    code: a.code || null,
                    question_index: a.question_index || (idx + 1)
                }))
            };

            const response = await fetch('/api/evaluate', {
                method: 'POST',
                headers,
                body: JSON.stringify(payload),
                signal: controller.signal
            });
            clearTimeout(timeoutId);

            if (response.ok) {
                const data = await response.json();
                if (data && (data.overall != null || data.overall_score != null) && data.radar) {
                    const normalizedQuestions = (data.questions || data.question_feedback || []).map((q, idx) => {
                        const origAns = (sess.answers || [])[idx] || (sess.answers || []).find(x => (x.questionIndex || x.question_index) === (q.index || q.question_index || idx + 1)) || {};
                        const qText = q.q || origAns.q || `Question ${idx + 1}`;
                        const aText = q.a || origAns.a || (typeof origAns === 'string' ? origAns : '');

                        return {
                            index: q.index || q.question_index || (idx + 1),
                            q: qText,
                            a: aText,
                            mode: q.mode || origAns.mode || 'text',
                            score: q.score || 80,
                            star_audit: q.star_audit || { s: true, t: true, a: true, r: true },
                            impressed: q.impressed || q.what_impressed || 'Direct and structured approach.',
                            improve: q.improve || q.what_to_improve || 'Quantify results and trade-offs.',
                            model_answer: q.model_answer || 'When answering this prompt, articulate the business problem first, define the constraints and options weighed, state your direct implementation steps, and conclude with verified metrics.'
                        };
                    });

                    const rubricObj = data.rubric || {
                        communication: clamp(Math.round((data.stats?.clarity_index || 85) * 0.95), 50, 98),
                        structure: clamp(Math.round((data.radar?.star_adherence || 80) * 0.98), 50, 98),
                        technical: clamp(Math.round((data.radar?.technical_depth || 82) * 0.98), 50, 98),
                        confidence: clamp(Math.round((data.stats?.clarity_index || 80) * 0.95), 50, 98)
                    };

                    // Guarantee 7 individual daywise steps: Day 1, Day 2, Day 3, Day 4, Day 5, Day 6, Day 7
                    const default7Days = [
                        { day: 1, title: 'STAR Story Banking', desc: 'Draft 5 reusable career stories covering complex debugging, cross-functional conflict, and architectural trade-offs.', tag: 'Foundation' },
                        { day: 2, title: 'Metric & Impact Quantification', desc: 'Attach concrete numerical impact (% latency reduction, RPS handled, churn prevented) to every resume project.', tag: 'Impact' },
                        { day: 3, title: 'Architecture & Trade-off Drills', desc: 'Practise justifying technology choices (e.g. SQL vs NoSQL, Redis vs Memcached) under interviewer pressure.', tag: 'Technical' },
                        { day: 4, title: 'Edge Case & Error Handling', desc: 'Proactively articulate network partitions, race conditions, and graceful degradation before being prompted.', tag: 'Robustness' },
                        { day: 5, title: 'Concise 60-Second Elevator Delivery', desc: 'Record yourself explaining your most complex achievement in under 75 seconds without filler words.', tag: 'Pacing' },
                        { day: 6, title: 'Timed Live Mock Simulation', desc: 'Complete a full 15-minute voice session on MockMate with Supportive or Challenging persona.', tag: 'Simulation' },
                        { day: 7, title: 'FAANG Calibration & Final Polish', desc: 'Review high-scoring model answers and practice the top 3 company-specific values for your target team.', tag: 'Calibration' }
                    ];

                    let normalizedRoadmap = default7Days;
                    if (Array.isArray(data.roadmap) && data.roadmap.length >= 7) {
                        normalizedRoadmap = data.roadmap.slice(0, 7).map((item, idx) => ({
                            day: idx + 1,
                            title: item.title || default7Days[idx].title,
                            desc: item.desc || default7Days[idx].desc,
                            tag: item.tag || default7Days[idx].tag
                        }));
                    } else if (Array.isArray(data.roadmap) && data.roadmap.length > 0) {
                        normalizedRoadmap = default7Days.map((defItem, idx) => {
                            if (data.roadmap[idx]) {
                                return {
                                    day: idx + 1,
                                    title: data.roadmap[idx].title || defItem.title,
                                    desc: data.roadmap[idx].desc || defItem.desc,
                                    tag: data.roadmap[idx].tag || defItem.tag
                                };
                            }
                            return defItem;
                        });
                    }

                    const normalized = {
                        overall: Number(data.overall ?? data.overall_score ?? 80),
                        verdict: data.verdict || 'HIRE',
                        executive_summary: data.executive_summary || 'Strong performance across technical and behavioral benchmarks.',
                        stats: data.stats || { star_score: 82, clarity_index: 88, technical_depth: 80, code_efficiency: 78 },
                        radar: data.radar || { technical_depth: 80, star_adherence: 85, conciseness_pace: 78, problem_decomposition: 82, edge_case_awareness: 74, algorithmic_efficiency: 76 },
                        rubric: rubricObj,
                        roadmap: normalizedRoadmap,
                        questions: normalizedQuestions
                    };

                    console.log('[MockMate] Successfully normalized /api/evaluate report:', normalized.verdict);
                    return normalized;
                }
            }
        } catch (err) {
            console.warn('[MockMate] /api/evaluate unavailable or timed out; utilizing client evaluation engine:', err.message);
        }

        return buildClientFallbackEvaluation(sess);
    }

    /* ───── Supabase Persistence ───── */
    async function persistEvaluationToSupabase(sessionId, evalData) {
        const client = await waitForSupabaseClient();
        if (!client || !window.isSupabaseConfigured()) {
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

            // 1. Ensure interview_sessions parent record exists
            const { data: existingSess } = await client
                .from('interview_sessions')
                .select('id, created_at')
                .eq('id', sessionId)
                .order('created_at', { ascending: false })
                .order('id', { ascending: true })
                .maybeSingle();

            if (!existingSess) {
                const sessData = {
                    id: sessionId,
                    user_id: finalUserId,
                    role: session.role || 'Software Engineer',
                    level: session.level || 'Mid-Level',
                    type: session.type || 'Technical',
                    persona: session.persona || 'Senior Interviewer',
                    session_length: Number(session.sessionLength) || 30,
                    voice: Boolean(session.voice),
                    duration_sec: Number(session.durationSec) || 0,
                    total: Number(session.total) || Math.max(session.answers?.length || 1, 1),
                    resume_name: session.resumeName || null,
                    resume_text: session.resumeText || null,
                    job_description: session.jobDescription || null
                };
                const { error: sessErr } = await client.from('interview_sessions').insert(sessData);
                if (sessErr && finalUserId) {
                    console.warn('[MockMate] Session insert retry with user_id=null:', sessErr.message);
                    sessData.user_id = null;
                    await client.from('interview_sessions').insert(sessData);
                }
            }

            // 2. Save evaluation into session_evaluations
            const evalPayload = {
                session_id: sessionId,
                overall: Math.round(clamp(Number(evalData.overall), 0, 100)),
                verdict: evalData.verdict || (evalData.overall >= 85 ? 'STRONG HIRE' : evalData.overall >= 75 ? 'HIRE' : evalData.overall >= 65 ? 'LEAN HIRE' : 'NEEDS PRACTICE'),
                communication: Math.round(clamp(Number(evalData.rubric?.communication ?? 80), 0, 100)),
                structure: Math.round(clamp(Number(evalData.rubric?.structure ?? 80), 0, 100)),
                technical: Math.round(clamp(Number(evalData.rubric?.technical ?? 80), 0, 100)),
                confidence: evalData.rubric?.confidence != null ? Math.round(clamp(Number(evalData.rubric.confidence), 0, 100)) : null,
                clarity: Math.round(clamp(Number(evalData.stats?.clarity_index || 85), 0, 100)),
                stats: evalData.stats || {},
                radar: evalData.radar || {},
                rubric: evalData.rubric || {},
                roadmap: evalData.roadmap || [],
                actions: evalData.roadmap || [],
                summary: String(evalData.executive_summary || '')
            };

            const { data: existingEval } = await client
                .from('session_evaluations')
                .select('id, created_at')
                .eq('session_id', sessionId)
                .order('created_at', { ascending: false })
                .order('id', { ascending: true })
                .maybeSingle();

            if (existingEval) {
                const { error: updErr } = await client.from('session_evaluations').update(evalPayload).eq('session_id', sessionId);
                if (updErr) console.error('[MockMate] Supabase session_evaluations update failed:', updErr);
                else console.log('[MockMate] session_evaluations updated successfully in Supabase');
            } else {
                const { error: insErr } = await client.from('session_evaluations').insert(evalPayload);
                if (insErr) console.error('[MockMate] Supabase session_evaluations insert failed:', insErr);
                else console.log('[MockMate] session_evaluations inserted successfully in Supabase');
            }

            // 3. Upsert questions breakdown, score, star audit, critique, and model answer into session_answers
            if (Array.isArray(evalData.questions) && evalData.questions.length > 0) {
                for (const q of evalData.questions) {
                    try {
                        const { data: existingAns } = await client
                            .from('session_answers')
                            .select('id, created_at')
                            .eq('session_id', sessionId)
                            .eq('question_index', q.index)
                            .order('created_at', { ascending: false })
                            .order('id', { ascending: true })
                            .maybeSingle();

                        if (existingAns) {
                            await client
                                .from('session_answers')
                                .update({
                                    score: q.score || null,
                                    star_audit: q.star_audit || {},
                                    impressed: q.impressed || null,
                                    improve: q.improve || null,
                                    model_answer: q.model_answer || null
                                })
                                .eq('id', existingAns.id);
                        } else {
                            await client
                                .from('session_answers')
                                .insert({
                                    session_id: sessionId,
                                    question_index: q.index,
                                    q: q.q,
                                    a: q.a || '',
                                    mode: q.mode || 'text',
                                    score: q.score || null,
                                    star_audit: q.star_audit || {},
                                    impressed: q.impressed || null,
                                    improve: q.improve || null,
                                    model_answer: q.model_answer || null
                                });
                        }
                    } catch (ansErr) {
                        console.warn('[MockMate] Answer detail upsert notice:', ansErr.message);
                    }
                }
            }

            setDbStatus('Supabase Saved ✓', false);
        } catch (err) {
            console.error('[MockMate] Supabase persistence error:', err);
            setDbStatus('Local Storage Only');
        }
    }

    /* ───── Trigger Evaluation ───── */
    const evalData = await evaluateInterviewSession(session);

    // Save to local storage cache for instant dashboard updates
    try {
        const list = store.get('mm-sessions', []);
        const enriched = {
            ...session,
            metrics: {
                overall: evalData.overall,
                communication: evalData.rubric.communication,
                structure: evalData.rubric.structure,
                technical: evalData.rubric.technical,
                confidence: evalData.rubric.confidence ?? null,
                clarity: evalData.stats?.clarity_index || 85
            },
            verdict: evalData.verdict,
            actions: evalData.roadmap
        };
        const idx = list.findIndex(s => s.id === session.id);
        if (idx >= 0) list[idx] = enriched; else list.unshift(enriched);
        // Client-side deterministic sort: newest first, tie-break by ID
        list.sort((a, b) => {
            const tA = new Date(a.createdAt || 0).getTime();
            const tB = new Date(b.createdAt || 0).getTime();
            if (tB !== tA) return tB - tA;
            return String(a.id || '').localeCompare(String(b.id || ''));
        });
        store.set('mm-sessions', list);
    } catch (_) {}

    // Async save to Supabase
    if (session.id) {
        void persistEvaluationToSupabase(session.id, evalData);
    }

    // Switch UI from Loading to Report
    $('#loading').hidden = true;
    $('#report').hidden = false;

    // Trigger Confetti Celebration if score is high!
    if (evalData.overall >= 75 && typeof window.confetti === 'function') {
        setTimeout(() => {
            window.confetti({
                particleCount: 90,
                spread: 75,
                origin: { y: 0.55 },
                colors: ['#10B981', '#0E9F7E', '#34D399', '#38BDF8', '#F59E0B']
            });
        }, 400);
    }

    /* ══════════════════════════════════════════════════════════════
       FEATURE 1: EXECUTIVE "HIRING VERDICT" HERO CARD
       ══════════════════════════════════════════════════════════════ */
    function renderHero() {
        const answeredN = (session.answers || []).filter(a => a.a && a.a.trim()).length;
        const fmtDur = (s) => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
        const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

        const chips = [
            ['<circle cx="8" cy="8" r="6.2" stroke="currentColor" stroke-width="1.6"/><path d="M8 4.6V8l2.2 1.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>', fmtDur(session.durationSec || 0)],
            ['<path d="M3 4.5h10v6H8l-3 2.5v-2.5H3z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>', `${answeredN} of ${session.total || answeredN} answered`],
            ['<rect x="2.5" y="3" width="11" height="10.5" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M2.5 6.5h11" stroke="currentColor" stroke-width="1.5"/>', fmtDate(session.createdAt)]
        ];
        if (session.level) chips.unshift(['<path d="M3 12V8m5 4V4m5 8V6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>', titleCase(session.level)]);
        if (session.type) chips.unshift(['<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>', titleCase(session.type)]);
        if (session.voice) chips.push(['<rect x="6" y="1.8" width="4" height="8" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 7.8a4.5 4.5 0 0 0 9 0" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>', 'Voice used']);

        const verdictMap = {
            'STRONG HIRE': { cls: 'verdict-strong', icon: 'bi-award-fill', label: 'STRONG HIRE' },
            'HIRE': { cls: 'verdict-hire', icon: 'bi-check-circle-fill', label: 'HIRE' },
            'LEAN HIRE': { cls: 'verdict-lean', icon: 'bi-hand-thumbs-up-fill', label: 'LEAN HIRE' },
            'NEEDS PRACTICE': { cls: 'verdict-needs-work', icon: 'bi-arrow-repeat', label: 'NEEDS PRACTICE' }
        };
        const vInfo = verdictMap[evalData.verdict] || verdictMap['HIRE'];

        const stats = evalData.stats || {
            star_score: 85,
            clarity_index: 88,
            technical_depth: 82,
            code_efficiency: 80
        };

        $('#hero').innerHTML = `
            <div>
                <div class="verdict-badge-wrap">
                    <span class="verdict-badge ${vInfo.cls}">
                        <i class="bi ${vInfo.icon}"></i>
                        Committee Verdict: ${vInfo.label}
                    </span>
                </div>
                <h1>${esc(session.role || 'Software Engineer')} <span style="font-weight:400;color:var(--mut);">· Candidate Report</span></h1>
                <p class="fb-summary">${esc(evalData.executive_summary)}</p>
                <div class="fb-meta">${chips.map(c => `<span><svg width="14" height="14" viewBox="0 0 16 16" fill="none">${c[0]}</svg>${esc(c[1])}</span>`).join('')}</div>
                
                <!-- Stats Ribbon -->
                <div class="fb-stats-ribbon">
                    <div class="stat-pill-card">
                        <span class="stat-pill-label"><i class="bi bi-star-fill text-warning"></i> STAR Score</span>
                        <span class="stat-pill-val">${stats.star_score}%</span>
                    </div>
                    <div class="stat-pill-card">
                        <span class="stat-pill-label"><i class="bi bi-lightning-charge-fill text-primary"></i> Clarity Index</span>
                        <span class="stat-pill-val">${stats.clarity_index}%</span>
                    </div>
                    <div class="stat-pill-card">
                        <span class="stat-pill-label"><i class="bi bi-layers-fill text-success"></i> Tech Depth</span>
                        <span class="stat-pill-val">${stats.technical_depth}%</span>
                    </div>
                    <div class="stat-pill-card">
                        <span class="stat-pill-label"><i class="bi bi-cpu-fill text-info"></i> Code / Logic</span>
                        <span class="stat-pill-val">${stats.code_efficiency}%</span>
                    </div>
                </div>
            </div>
            <div class="fb-score" aria-label="Overall score ${evalData.overall} out of 100">
                <svg width="190" height="190" viewBox="0 0 190 190">
                    <circle class="track" cx="95" cy="95" r="85" fill="none" stroke-width="12"/>
                    <circle class="fill" id="ringFill" cx="95" cy="95" r="85" fill="none" stroke-width="12"/>
                </svg>
                <div class="fb-score-in">
                    <b id="scoreNum">0</b>
                    <small>Overall</small>
                </div>
            </div>`;

        requestAnimationFrame(() => requestAnimationFrame(() => {
            const ring = $('#ringFill');
            if (ring) ring.style.strokeDashoffset = String(534 - 534 * (evalData.overall / 100));
        }));
        countUp($('#scoreNum'), evalData.overall, 1400);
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

    /* ══════════════════════════════════════════════════════════════
       FEATURE 2: VISUAL 6-AXIS COMPETENCY SPIDER / RADAR CHART
       ══════════════════════════════════════════════════════════════ */
    function renderRadarChart() {
        const radar = evalData.radar || {
            technical_depth: 80,
            star_adherence: 85,
            conciseness_pace: 78,
            problem_decomposition: 82,
            edge_case_awareness: 74,
            algorithmic_efficiency: 76
        };

        const axes = [
            { key: 'technical_depth', label: 'Technical Depth', val: radar.technical_depth || 80 },
            { key: 'star_adherence', label: 'STAR Adherence', val: radar.star_adherence || 85 },
            { key: 'conciseness_pace', label: 'Pacing & Conciseness', val: radar.conciseness_pace || radar.conciseness || 78 },
            { key: 'problem_decomposition', label: 'Problem Structuring', val: radar.problem_decomposition || 82 },
            { key: 'edge_case_awareness', label: 'Edge-Case Awareness', val: radar.edge_case_awareness || radar.edge_cases || 74 },
            { key: 'algorithmic_efficiency', label: 'Algorithmic Rigor', val: radar.algorithmic_efficiency || radar.code_efficiency || 76 }
        ];

        const cx = 180, cy = 180, r = 110;
        const total = axes.length;

        // Compute polar coordinate helpers
        const getPoint = (angleDeg, radius) => {
            const rad = (angleDeg - 90) * (Math.PI / 180);
            return {
                x: cx + radius * Math.cos(rad),
                y: cy + radius * Math.sin(rad)
            };
        };

        // Concentric grid rings (20%, 40%, 60%, 80%, 100%)
        const gridRings = [0.2, 0.4, 0.6, 0.8, 1.0].map(level => {
            const pts = axes.map((_, i) => {
                const pt = getPoint(i * (360 / total), r * level);
                return `${pt.x},${pt.y}`;
            }).join(' ');
            return `<polygon points="${pts}" fill="none" stroke="rgba(15,23,42,0.08)" stroke-width="1.2" />`;
        }).join('');

        // Spokes radiating from center
        const spokes = axes.map((_, i) => {
            const pt = getPoint(i * (360 / total), r);
            return `<line x1="${cx}" y1="${cy}" x2="${pt.x}" y2="${pt.y}" stroke="rgba(15,23,42,0.12)" stroke-width="1.2" stroke-dasharray="3,3" />`;
        }).join('');

        // Candidate Data Polygon
        const polyPoints = axes.map((a, i) => {
            const radius = r * (clamp(a.val, 20, 100) / 100);
            const pt = getPoint(i * (360 / total), radius);
            return `${pt.x},${pt.y}`;
        }).join(' ');

        // Node Circles & Tooltips
        const nodeCircles = axes.map((a, i) => {
            const radius = r * (clamp(a.val, 20, 100) / 100);
            const pt = getPoint(i * (360 / total), radius);
            return `
                <circle cx="${pt.x}" cy="${pt.y}" r="5" fill="#10B981" stroke="#fff" stroke-width="2" style="filter: drop-shadow(0 2px 4px rgba(16,185,129,0.5));" />
                <circle cx="${pt.x}" cy="${pt.y}" r="9" fill="none" stroke="#10B981" stroke-opacity="0.3" stroke-width="1.5" />
            `;
        }).join('');

        // Labels around perimeter
        const labels = axes.map((a, i) => {
            const labelPt = getPoint(i * (360 / total), r + 26);
            let anchor = 'middle';
            if (labelPt.x < cx - 10) anchor = 'end';
            else if (labelPt.x > cx + 10) anchor = 'start';

            return `
                <text x="${labelPt.x}" y="${labelPt.y - 4}" text-anchor="${anchor}" font-family="'Inter', sans-serif" font-size="11" font-weight="700" fill="#0F172A">
                    ${esc(a.label)}
                </text>
                <text x="${labelPt.x}" y="${labelPt.y + 10}" text-anchor="${anchor}" font-family="'JetBrains Mono', monospace" font-size="10" font-weight="800" fill="#0E9F7E">
                    ${a.val}/100
                </text>
            `;
        }).join('');

        const svgHtml = `
            <svg class="radar-svg" viewBox="0 0 360 360" width="360" height="360">
                <defs>
                    <radialGradient id="radarPolyGrad" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stop-color="#34D399" stop-opacity="0.45" />
                        <stop offset="100%" stop-color="#0E9F7E" stop-opacity="0.15" />
                    </radialGradient>
                </defs>
                ${gridRings}
                ${spokes}
                <polygon points="${polyPoints}" fill="url(#radarPolyGrad)" stroke="#10B981" stroke-width="2.6" stroke-linejoin="round" style="filter: drop-shadow(0 4px 12px rgba(16,185,129,0.3));" />
                ${nodeCircles}
                ${labels}
            </svg>
        `;

        $('#radarWrap').innerHTML = svgHtml;
    }

    /* ───── Rubric Scores Grid ───── */
    function renderRubric() {
        const RUBRIC = {
            communication: { label: 'Communication', icon: '<path d="M3 4.5h10v6H8l-3 2.5v-2.5H3z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>' },
            structure: { label: 'Structure', icon: '<path d="M3 3.5h4v3H3zM9 9.5h4v3H9zM5 6.5v4h4" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/>' },
            technical: { label: 'Technical', icon: '<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' },
            confidence: { label: 'Confidence', icon: '<rect x="6" y="1.8" width="4" height="8" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M3.5 7.8a4.5 4.5 0 0 0 9 0M8 12.3v2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' }
        };

        const INSIGHT = {
            communication: { hi: 'Clear, concise, and easy to follow. Your answers land cleanly without rambling.', mid: 'Mostly clear. Lead with your conclusion and reduce filler words for a sharper impression.', lo: 'Answers tend to drift. Open with a one-sentence headline, then unpack details.' },
            structure: { hi: 'Excellent narrative arc: clear context, specific actions taken, and measurable outcomes delivered.', mid: 'Good ideas, but the connection between the problem and the final result can be tighter.', lo: 'Answers jump around. Anchor every story in the STAR format (Situation, Task, Action, Result).' },
            technical: { hi: 'Strong technical depth — you articulated trade-offs, architecture choices, and rationale clearly.', mid: 'Good foundation. Add more concrete specifics: named technologies, performance metrics, and edge cases.', lo: 'Keep answers grounded: state the specific tech stack, constraints faced, and why you made the decision.' },
            confidence: { hi: 'Poised and decisive delivery with minimal hesitation.', mid: 'Good natural pace. A few hedging phrases softened your statements — speak with ownership.', lo: 'Frequent hedging. Take a calm 1-second pause instead of filling silence with words.' }
        };

        const bandOf = (v) => (v >= 80 ? 'hi' : v >= 65 ? 'mid' : 'lo');
        const BAND_LABEL = { hi: 'Excellent', mid: 'Good', lo: 'Needs work' };

        const r = evalData.rubric;
        const keys = Object.keys(r);
        const box = $('#rubric');
        box.className = 'fb-rubric' + (keys.length === 3 ? ' three' : '');

        box.innerHTML = keys.map((k, i) => {
            const v = r[k], b = bandOf(v);
            return `<article class="glass fb-rcard" style="--i:${i}">
                <div class="fb-rtop">
                    <span class="fb-ricon"><svg width="18" height="18" viewBox="0 0 16 16" fill="none">${RUBRIC[k].icon}</svg></span>
                    <span class="fb-band band-${b}">${BAND_LABEL[b]}</span>
                </div>
                <div class="fb-rlabel">${RUBRIC[k].label}</div>
                <div class="fb-rscore"><b>${v}</b><small>/ 100</small></div>
                <div class="fb-bar"><i class="${b === 'hi' ? '' : b}" data-w="${v}"></i></div>
                <p class="fb-rtext">${esc(INSIGHT[k]?.[b] || 'Solid performance across key criteria.')}</p>
            </article>`;
        }).join('');

        setTimeout(() => $$('.fb-bar i', box).forEach(i => { i.style.width = i.dataset.w + '%'; }), 320);
        $('#rubricNote').textContent = `${keys.length} core metrics assessed`;
    }

    /* ══════════════════════════════════════════════════════════════
       FEATURE 4: TAILORED 7-DAY ACTION ROADMAP
       ══════════════════════════════════════════════════════════════ */
    function renderRoadmap() {
        const defaultRoadmap = [
            { day: 1, title: 'STAR Story Banking', desc: 'Draft 5 reusable career stories covering complex debugging, cross-functional conflict, and architectural trade-offs.', tag: 'Foundation' },
            { day: 2, title: 'Metric & Impact Quantification', desc: 'Attach concrete numerical impact (% latency reduction, RPS handled, churn prevented) to every resume project.', tag: 'Impact' },
            { day: 3, title: 'Architecture & Trade-off Drills', desc: 'Practise justifying technology choices (e.g. SQL vs NoSQL, Redis vs Memcached) under interviewer pressure.', tag: 'Technical' },
            { day: 4, title: 'Edge Case & Error Handling', desc: 'Proactively articulate network partitions, race conditions, and graceful degradation before being prompted.', tag: 'Robustness' },
            { day: 5, title: 'Concise 60-Second Elevator Delivery', desc: 'Record yourself explaining your most complex achievement in under 75 seconds without filler words.', tag: 'Pacing' },
            { day: 6, title: 'Timed Live Mock Simulation', desc: 'Complete a full 15-minute voice session on MockMate with Supportive or Challenging persona.', tag: 'Simulation' },
            { day: 7, title: 'FAANG Calibration & Final Polish', desc: 'Review high-scoring model answers and practice the top 3 company-specific values for your target team.', tag: 'Calibration' }
        ];

        const rawList = Array.isArray(evalData.roadmap) && evalData.roadmap.length ? evalData.roadmap : defaultRoadmap;
        // Strictly guarantee daywise sequence: Day 1, Day 2, Day 3, Day 4, Day 5, Day 6, Day 7
        const roadmapItems = rawList.map((item, idx) => ({
            ...item,
            day: idx + 1
        }));

        const storageKey = 'mm-roadmap-' + session.id;
        let completedDays = new Set(store.get(storageKey, []));

        function updateProgress() {
            const doneCount = completedDays.size;
            const pct = Math.round((doneCount / roadmapItems.length) * 100);
            $('#roadmapProgressText').textContent = `${doneCount} of ${roadmapItems.length} completed (${pct}%)`;
            $('#roadmapProgressBar').style.width = `${pct}%`;
        }

        $('#roadmapList').innerHTML = roadmapItems.map(item => {
            const isDone = completedDays.has(item.day);
            return `
                <div class="fb-roadmap-item ${isDone ? 'completed' : ''}" data-day="${item.day}">
                    <div class="roadmap-check-box">
                        <i class="bi bi-check-lg" style="display: ${isDone ? 'block' : 'none'};"></i>
                    </div>
                    <span class="roadmap-day-pill">DAY ${item.day}</span>
                    <div class="roadmap-content">
                        <h4>
                            <span class="roadmap-title">${esc(item.title)}</span>
                            <span class="roadmap-tag">${esc(item.tag || 'Action')}</span>
                        </h4>
                        <p>${esc(item.desc)}</p>
                    </div>
                </div>
            `;
        }).join('');

        updateProgress();

        // Checkbox click toggle
        $$('.fb-roadmap-item').forEach(el => {
            el.addEventListener('click', () => {
                const day = Number(el.dataset.day);
                const isCompleted = el.classList.contains('completed');
                if (isCompleted) {
                    el.classList.remove('completed');
                    el.querySelector('.roadmap-check-box i').style.display = 'none';
                    completedDays.delete(day);
                } else {
                    el.classList.add('completed');
                    el.querySelector('.roadmap-check-box i').style.display = 'block';
                    completedDays.add(day);
                }
                store.set(storageKey, [...completedDays]);
                updateProgress();
            });
        });
    }

    /* ══════════════════════════════════════════════════════════════
       FEATURE 3: INTERACTIVE QUESTION BREAKDOWN & MODEL ANSWERS
       ══════════════════════════════════════════════════════════════ */
    function renderBreakdown() {
        const rawQuestions = evalData.questions || [];
        // Strict client-side deterministic sort: question index progression, then tie-break by question prompt
        const questions = rawQuestions.slice().sort((a, b) => {
            const idxA = Number(a.index || a.question_index || 0);
            const idxB = Number(b.index || b.question_index || 0);
            if (idxA !== idxB) return idxA - idxB;
            return String(a.q || '').localeCompare(String(b.q || ''));
        });

        $('#breakdownNote').textContent = `${questions.length} question${questions.length === 1 ? '' : 's'} recorded & reviewed`;

        if (!questions.length) {
            $('#breakdown').innerHTML = '<div class="fb-rnote">No answers were recorded in this session. Start a new interview to see full question critiques.</div>';
            return;
        }

        $('#breakdown').innerHTML = questions.map((q, i) => {
            const star = q.star_audit || { s: true, t: true, a: true, r: true };
            const bandCls = q.score >= 85 ? 'band-hi' : q.score >= 70 ? 'band-mid' : 'band-lo';
            const bandLabel = q.score >= 85 ? 'Strong' : q.score >= 70 ? 'Solid' : 'Needs Depth';
            const modeLabel = titleCase(q.mode || 'text');
            const seqNum = `#${String(i + 1).padStart(2, '0')}`;
            const fallbackA = (session?.answers || [])[i]?.a || '';
            const finalAnsText = (q.a && q.a.trim()) ? q.a : (fallbackA && fallbackA.trim()) ? fallbackA : '(No response recorded)';

            return `
                <details class="glass fb-q" style="--i:${i}" ${i === 0 ? 'open' : ''}>
                    <summary>
                        <span class="fb-qn">${seqNum}</span>
                        <span class="fb-qt">${esc(q.q)}</span>
                        <div class="star-audit-group">
                            <span class="star-pill ${star.s ? 'active' : 'missing'}" title="${star.s ? 'Situation Detected' : 'Situation Missing'}">S</span>
                            <span class="star-pill ${star.t ? 'active' : 'missing'}" title="${star.t ? 'Task Detected' : 'Task Missing'}">T</span>
                            <span class="star-pill ${star.a ? 'active' : 'missing'}" title="${star.a ? 'Action Detected' : 'Action Missing'}">A</span>
                            <span class="star-pill ${star.r ? 'active' : 'missing'}" title="${star.r ? 'Result Detected' : 'Result Missing'}">R</span>
                        </div>
                        <span class="fb-band ${bandCls}" style="margin-left: 10px;">${bandLabel} · ${q.score}%</span>
                    </summary>
                    <div class="fb-qbody">
                        <h5>Your Answer · ${esc(modeLabel)}</h5>
                        <p class="fb-user-answer">
                            "${esc(finalAnsText)}"
                        </p>

                        <!-- Split Critique Grid -->
                        <div class="critique-grid">
                            <div class="critique-box impressed">
                                <h6><i class="bi bi-check2-circle"></i> What Impressed the Interviewer</h6>
                                <p style="margin:0;">${esc(q.impressed || 'Solid communication and ownership displayed.')}</p>
                            </div>
                            <div class="critique-box improve">
                                <h6><i class="bi bi-lightbulb"></i> Areas to Elevate</h6>
                                <p style="margin:0;">${esc(q.improve || 'State concrete numerical results and architectural trade-offs.')}</p>
                            </div>
                        </div>

                        <!-- Expandable Model Answer Accordion -->
                        <div class="model-answer-accordion">
                            <div class="model-answer-header" data-toggle="accordion">
                                <span><i class="bi bi-stars text-warning me-2"></i><b>Model Answer:</b> How a Staff Engineer Would Answer</span>
                                <i class="bi bi-chevron-down"></i>
                            </div>
                            <div class="model-answer-body">
                                ${esc(q.model_answer || 'When answering this prompt, articulate the business problem first, define the constraints and options weighed, state your direct implementation steps, and conclude with verified metrics.')}
                            </div>
                        </div>
                    </div>
                </details>
            `;
        }).join('');

        // Accordion toggle handlers
        $$('.model-answer-header').forEach(hdr => {
            hdr.addEventListener('click', (e) => {
                e.stopPropagation();
                const acc = hdr.closest('.model-answer-accordion');
                acc.classList.toggle('open');
            });
        });
    }

    /* ══════════════════════════════════════════════════════════════
       FEATURE 5: EXPORT ACTIONS & CLIPBOARD SUMMARY
       ══════════════════════════════════════════════════════════════ */
    function setupExportActions() {
        const copyBtn = $('#copySummaryBtn');
        if (copyBtn) {
            copyBtn.addEventListener('click', async () => {
                const textToCopy = `MockMate AI Executive Feedback Report
Role: ${session.role || 'Software Engineer'} (${session.level || 'Mid-Level'})
Hiring Verdict: ${evalData.verdict} (Score: ${evalData.overall}/100)

Executive Summary:
${evalData.executive_summary}

Competency Matrix:
• Technical Depth: ${evalData.radar?.technical_depth || 80}/100
• STAR Adherence: ${evalData.radar?.star_adherence || 85}/100
• Problem Structuring: ${evalData.radar?.problem_decomposition || 82}/100
• Pacing & Conciseness: ${evalData.radar?.conciseness_pace || 78}/100`;

                try {
                    await navigator.clipboard.writeText(textToCopy);
                    const icon = $('#copyIcon');
                    if (icon) icon.className = 'bi bi-check2 text-success';
                    $('#copySummaryLabel').textContent = 'Copied to Clipboard!';
                    toast('✓ Executive summary copied to clipboard');
                    setTimeout(() => {
                        if (icon) icon.className = 'bi bi-clipboard';
                        $('#copySummaryLabel').textContent = 'Copy Executive Summary';
                    }, 2500);
                } catch (e) {
                    toast('Failed to copy to clipboard');
                }
            });
        }

        const exportBtn = $('#exportBtn');
        if (exportBtn) {
            exportBtn.addEventListener('click', async () => {
                exportBtn.classList.add('busy');
                $('#exportLabel').textContent = 'Generating PDF…';

                try {
                    if (!window.jspdf || !window.jspdf.jsPDF) {
                        toast('PDF library loading... please try again in 1 second');
                        return;
                    }

                    const { jsPDF } = window.jspdf;
                    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
                    const margin = 40;
                    let y = 50;

                    // Header
                    doc.setFillColor(14, 159, 126);
                    doc.rect(margin, y, 532, 4, 'F');
                    y += 24;

                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(20);
                    doc.setTextColor(15, 23, 42);
                    doc.text('MockMate AI — Executive Interview Report', margin, y);
                    y += 18;

                    doc.setFontSize(11);
                    doc.setFont('helvetica', 'normal');
                    doc.setTextColor(100, 116, 139);
                    doc.text(`Candidate Practice Assessment  ·  Date: ${new Date(session.createdAt || Date.now()).toLocaleDateString()}`, margin, y);
                    y += 24;

                    // Verdict Banner Box
                    doc.setFillColor(240, 253, 250);
                    doc.setDrawColor(16, 185, 129);
                    doc.roundedRect(margin, y, 532, 54, 8, 8, 'FD');

                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(14);
                    doc.setTextColor(14, 159, 126);
                    doc.text(`COMMITTEE VERDICT: ${evalData.verdict} (${evalData.overall}/100)`, margin + 16, y + 22);

                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(10);
                    doc.setTextColor(51, 65, 85);
                    doc.text(`Role: ${session.role || 'Software Engineer'}  |  Level: ${session.level || 'Mid-Level'}  |  Type: ${session.type || 'Technical'}`, margin + 16, y + 40);
                    y += 72;

                    // Executive Summary
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(12);
                    doc.setTextColor(15, 23, 42);
                    doc.text('Executive AI Assessment', margin, y);
                    y += 14;

                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(10);
                    doc.setTextColor(51, 65, 85);
                    const summaryLines = doc.splitTextToSize(evalData.executive_summary || '', 532);
                    doc.text(summaryLines, margin, y);
                    y += summaryLines.length * 14 + 16;

                    // 6-Axis Competency Matrix
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(12);
                    doc.setTextColor(15, 23, 42);
                    doc.text('6-Axis Competency Diagnostic', margin, y);
                    y += 16;

                    const r = evalData.radar || {};
                    const matrixLines = [
                        `• Technical Depth: ${r.technical_depth || 80}/100      • STAR Adherence: ${r.star_adherence || 85}/100`,
                        `• Problem Structuring: ${r.problem_decomposition || 82}/100   • Pacing & Conciseness: ${r.conciseness_pace || 78}/100`,
                        `• Edge-Case Awareness: ${r.edge_case_awareness || 74}/100  • Algorithmic Rigor: ${r.algorithmic_efficiency || 76}/100`
                    ];
                    doc.setFont('helvetica', 'normal');
                    doc.setFontSize(10);
                    matrixLines.forEach(line => {
                        doc.text(line, margin + 10, y);
                        y += 14;
                    });
                    y += 16;

                    // Question Breakdown
                    doc.setFont('helvetica', 'bold');
                    doc.setFontSize(12);
                    doc.setTextColor(15, 23, 42);
                    doc.text('Question Breakdown & Feedback', margin, y);
                    y += 16;

                    (evalData.questions || []).forEach((q, idx) => {
                        if (y > 680) {
                            doc.addPage();
                            y = 50;
                        }

                        doc.setFont('helvetica', 'bold');
                        doc.setFontSize(10);
                        doc.setTextColor(14, 159, 126);
                        doc.text(`Q${idx + 1}: ${q.q}`, margin, y);
                        y += 14;

                        doc.setFont('helvetica', 'italic');
                        doc.setFontSize(9);
                        doc.setTextColor(71, 85, 105);
                        const ansLines = doc.splitTextToSize(`Candidate: "${q.a || '(No response)'}"`, 510);
                        doc.text(ansLines, margin + 12, y);
                        y += ansLines.length * 12 + 6;

                        doc.setFont('helvetica', 'normal');
                        doc.setFontSize(9);
                        doc.setTextColor(15, 23, 42);
                        const fbLines = doc.splitTextToSize(`Critique: ${q.impressed} ${q.improve}`, 510);
                        doc.text(fbLines, margin + 12, y);
                        y += fbLines.length * 12 + 14;
                    });

                    doc.save(`MockMate_Feedback_${(session.role || 'Interview').replace(/\s+/g, '_')}_${Date.now()}.pdf`);
                    toast('✓ PDF Report downloaded successfully');
                } catch (err) {
                    console.error('[MockMate] PDF generation error:', err);
                    toast('PDF generation failed: ' + err.message);
                } finally {
                    exportBtn.classList.remove('busy');
                    $('#exportLabel').textContent = 'Download Full PDF';
                }
            });
        }
    }

    /* ───── Retry Card Setup ───── */
    function setupRetry() {
        const btn = $('#retryBtn'), countEl = $('#retryCount'), hint = $('#retryHint');
        const weakest = Object.entries(evalData.rubric).sort((a, b) => a[1] - b[1])[0][0];
        $('#retryFocus').textContent = `Focus: ${titleCase(weakest)} (${evalData.rubric[weakest]}/100)`;

        let n = 1;
        const ind = $('#retryInd');
        const moveInd = () => {
            const a = $('button.active', countEl);
            if (a && ind) {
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

    /* ───── Badges & Mode Banner ───── */
    function renderBadges() {
        const b = $('#modeBadge'), banner = $('#banner');
        let label = '', cls = '', msg = '';
        if (replay) { label = 'Replay'; cls = 'amber'; msg = 'Replay mode — read-only. Reviewing past session feedback.'; }
        else if (mini) { label = 'Retry round'; msg = 'Mini feedback for your targeted retry round.'; }
        else if (isSample) { label = 'Sample'; cls = 'amber'; msg = 'Sample report displayed. Complete an interview to see your live recorded answers.'; }
        if (label) { b.hidden = false; b.textContent = label; b.className = 'fb-mode-badge ' + cls; }
        if (msg) {
            banner.hidden = false;
            banner.className = 'fb-banner ' + cls;
            banner.innerHTML = `<i class="bi bi-info-circle me-2"></i><span>${esc(msg)}</span>`;
        }
    }

    /* ───── Execution ───── */
    renderBadges();
    renderHero();
    renderRadarChart();
    renderRubric();
    renderRoadmap();
    renderBreakdown();
    setupExportActions();
    setupRetry();
});
