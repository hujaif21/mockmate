((async () => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const read = (key, fallback) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (_) { return fallback; } };
  const write = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) { } };
  const clamp = (n, a = 30, b = 98) => Math.max(a, Math.min(b, n));
  const DAY = 86400000;

  /* ───── Rule-based scoring fallback ───── */
  const wordRe = /\b[\w'-]+\b/g;
  const patterns = {
    structure: /\b(situation|task|action|result|outcome|because|therefore|first|then|finally)\b/gi,
    technical: /\b(api|cache|database|sql|index|latency|scal\w*|queue|test\w*|react|state|async|complexity|big-?o|trade-off\w*|microservice\w*|deploy\w*|architecture|performance|python|javascript|flutter)\b/gi,
    filler: /\b(maybe|i think|kind of|sort of|probably|um+|uh+|like|i guess|basically)\b/gi
  };

  function score(s) {
    if (s.metrics) return s.metrics;
    const answers = (s.answers || []).filter(a => a && a.a && a.a.trim());
    const n = Math.max(1, answers.length), texts = answers.map(a => a.a);
    const words = texts.reduce((sum, t) => sum + (t.match(wordRe) || []).length, 0) / n;
    const hits = re => texts.reduce((sum, t) => sum + (t.match(re) || []).length, 0) / n;
    const comm = clamp(Math.round(52 + Math.min(32, words / 2.8) - hits(patterns.filler) * 2));
    const structure = clamp(Math.round(46 + Math.min(38, hits(patterns.structure) * 5)));
    const technical = clamp(Math.round(48 + Math.min(40, hits(patterns.technical) * 7) + (answers.some(a => a.mode === 'code') ? 6 : 0)));
    const confidence = clamp(Math.round(80 - hits(patterns.filler) * 5 + (words > 35 ? 5 : 0)));
    const clarity = clamp(Math.round(comm * 0.55 + structure * 0.45));
    return {
      communication: comm,
      structure,
      technical,
      confidence,
      clarity,
      overall: Math.round((comm + structure + technical + confidence + clarity) / 5)
    };
  }

  /* ───── Helper to ensure Supabase client is ready ───── */
  async function waitForSupabaseClient() {
    if (window.mockmateSupabase) return window.mockmateSupabase;
    for (let i = 0; i < 20; i++) {
      await new Promise(r => setTimeout(r, 80));
      if (window.mockmateSupabase) return window.mockmateSupabase;
    }
    return window.mockmateSupabase || null;
  }

  let sessions = [];
  let authenticatedName = '';

  try {
    const client = await waitForSupabaseClient();
    let authUserId = null;

    if (client && window.isSupabaseConfigured()) {
      const { data: { session }, error: authError } = await client.auth.getSession();
      if (!authError && session?.user?.id) {
        authUserId = session.user.id;
        authenticatedName = session.user.user_metadata?.name || session.user.user_metadata?.full_name || '';
      }
    }

    if (client && window.isSupabaseConfigured()) {
      let query = client
        .from('interview_sessions')
        .select('id, user_id, role, level, type, persona, session_length, focus_areas, job_description, resume_url, voice, duration_sec, total, retry_of, notes, created_at')
        .order('created_at', { ascending: false })
        .order('id', { ascending: true })
        .limit(50);

      if (authUserId) {
        query = query.eq('user_id', authUserId);
      } else {
        const local = read('mm-sessions', []);
        const localIds = Array.isArray(local) ? local.map(s => s.id).filter(Boolean) : [];
        if (localIds.length) {
          query = query.in('id', localIds);
        } else {
          query = null;
        }
      }

      let rows = [];
      if (query) {
        const { data, error: sessionsError } = await query;
        if (!sessionsError && data) rows = data;
      }

      const sessionIds = rows.map(r => r.id);
      let answerRows = [];
      let evalRows = [];

      if (sessionIds.length) {
        const { data: answersData } = await client
          .from('session_answers')
          .select('id, session_id, question_index, q, a, mode, created_at')
          .in('session_id', sessionIds)
          .order('question_index', { ascending: true })
          .order('created_at', { ascending: true })
          .order('id', { ascending: true });
        answerRows = answersData || [];

        const { data: evalsData } = await client
          .from('session_evaluations')
          .select('id, session_id, overall, verdict, radar, stats, roadmap, communication, structure, technical, confidence, clarity, actions, summary, created_at')
          .in('session_id', sessionIds)
          .order('created_at', { ascending: false })
          .order('id', { ascending: true });
        evalRows = evalsData || [];
      }

      const answersBySession = new Map();
      answerRows.forEach(row => {
        const list = answersBySession.get(row.session_id) || [];
        list.push({ id: row.id, q: row.q, a: row.a, mode: row.mode, questionIndex: row.question_index, createdAt: Date.parse(row.created_at) || Date.now() });
        answersBySession.set(row.session_id, list);
      });
      answersBySession.forEach(list => {
        list.sort((a, b) => {
          const idxA = Number(a.questionIndex || 0);
          const idxB = Number(b.questionIndex || 0);
          if (idxA !== idxB) return idxA - idxB;
          const tA = new Date(a.createdAt || 0).getTime();
          const tB = new Date(b.createdAt || 0).getTime();
          if (tA !== tB) return tA - tB;
          return String(a.id || '').localeCompare(String(b.id || ''));
        });
      });

      const evalsBySession = new Map();
      evalRows.forEach(row => {
        evalsBySession.set(row.session_id, {
          overall: row.overall,
          verdict: row.verdict || (row.overall >= 85 ? 'STRONG HIRE' : row.overall >= 75 ? 'HIRE' : row.overall >= 65 ? 'LEAN HIRE' : 'NEEDS PRACTICE'),
          communication: row.communication,
          structure: row.structure,
          technical: row.technical,
          confidence: row.confidence,
          clarity: row.clarity || Math.round(row.communication * 0.55 + row.structure * 0.45),
          stats: row.stats,
          radar: row.radar,
          roadmap: row.roadmap,
          actions: row.roadmap || row.actions,
          summary: row.summary
        });
      });

      if (rows.length) {
        sessions = rows.map(row => ({
          id: row.id,
          role: row.role,
          level: row.level,
          type: row.type,
          persona: row.persona,
          sessionLength: row.session_length,
          focusAreas: row.focus_areas || [],
          resumeUrl: row.resume_url,
          voice: row.voice,
          durationSec: row.duration_sec,
          total: row.total,
          retryOf: row.retry_of,
          createdAt: Date.parse(row.created_at) || Date.now(),
          answers: answersBySession.get(row.id) || [],
          metrics: evalsBySession.get(row.id) || null
        }));
        // Enforce deterministic client-side order: newest first, tie-break by ID
        sessions.sort((a, b) => {
          const tA = new Date(a.createdAt || 0).getTime();
          const tB = new Date(b.createdAt || 0).getTime();
          if (tB !== tA) return tB - tA;
          return String(a.id || '').localeCompare(String(b.id || ''));
        });
        write('mm-sessions', sessions);
        console.log(`[MockMate] Dashboard loaded ${sessions.length} sessions from Supabase`);
      }
    }
  } catch (error) {
    console.warn('[MockMate] Supabase dashboard load warning:', error.message);
  }

  // Fallback to localStorage if Supabase returned 0 sessions or client was offline
  if (!sessions.length) {
    const local = read('mm-sessions', []);
    if (Array.isArray(local) && local.length) {
      sessions = local.sort((a, b) => {
        const tA = new Date(a.createdAt || a.created_at || 0).getTime();
        const tB = new Date(b.createdAt || b.created_at || 0).getTime();
        if (tB !== tA) return tB - tA;
        return String(a.id || '').localeCompare(String(b.id || ''));
      });
      console.log(`[MockMate] Dashboard loaded ${sessions.length} sessions from local cache`);
    }
  }

  const all = sessions.map(s => {
    const m = s.metrics || score(s);
    let v = s.verdict;
    if (!v) {
      if (m.overall >= 85) v = 'STRONG HIRE';
      else if (m.overall >= 75) v = 'HIRE';
      else if (m.overall >= 65) v = 'LEAN HIRE';
      else v = 'NEEDS PRACTICE';
    }
    return { ...s, metrics: m, verdict: v };
  });

  // Strict client-side deterministic sort (Newest First)
  all.sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    if (tB !== tA) return tB - tA;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  // Chronological progression copy (Oldest First) for charts and sparklines
  const chronological = [...all].sort((a, b) => {
    const tA = new Date(a.createdAt || 0).getTime();
    const tB = new Date(b.createdAt || 0).getTime();
    if (tA !== tB) return tA - tB;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });

  const latest = all[0];
  const prev = all[1];

  const labels = {
    overall: 'Overall Performance',
    communication: 'Communication',
    structure: 'STAR Structure',
    technical: 'Technical Depth',
    confidence: 'Confidence & Delivery',
    clarity: 'Clarity Index'
  };

  /* ───── Greeting & Candidate Avatar ───── */
  const user = read('mm-user', {});
  let displayName = authenticatedName || ((user && (user.name || user.fullName)) ? String(user.name || user.fullName).trim().split(/\s+/)[0] : '');
  if (displayName) {
    $('#welcomeTitle').innerHTML = `Welcome back, <em>${esc(displayName)}.</em>`;
    $('#avatar').textContent = displayName[0].toUpperCase();
  }

  if (latest?.id) {
    const reportLink = `feedback.html?session=${encodeURIComponent(latest.id)}`;
    const btn = $('#latestReportBtn');
    if (btn) btn.href = reportLink;
  }

  /* ══════════════════════════════════════════════════════════════
     FEATURE 1: FAANG INTERVIEW READINESS GAUGE & COMMITTEE TIER
     ══════════════════════════════════════════════════════════════ */
  function renderReadinessGauge() {
    let readinessVal = 75;
    if (all.length > 0) {
      // Exponential moving average favoring recent performances
      const recent = all.slice(-4);
      let weightedSum = 0, weightTotal = 0;
      recent.forEach((s, idx) => {
        const w = idx + 1;
        weightedSum += s.metrics.overall * w;
        weightTotal += w;
      });
      readinessVal = Math.round(weightedSum / weightTotal);
    }
    readinessVal = clamp(readinessVal, 40, 98);

    $('#readinessScore').textContent = `${readinessVal}%`;

    const ring = $('#gaugeRing');
    if (ring) {
      const circ = 427;
      ring.style.strokeDashoffset = String(circ - (circ * readinessVal / 100));
    }

    const tierLabel = $('#tierLabel');
    let tierText = 'HIRE';
    let tierClass = 'verdict-hire';
    if (readinessVal >= 85) {
      tierText = 'STRONG HIRE · TIER 1';
      tierClass = 'verdict-strong';
    } else if (readinessVal >= 75) {
      tierText = 'HIRE · MARKET READY';
      tierClass = 'verdict-hire';
    } else if (readinessVal >= 65) {
      tierText = 'LEAN HIRE · DEVELOPING';
      tierClass = 'verdict-lean';
    } else {
      tierText = 'NEEDS PRACTICE';
      tierClass = 'verdict-needs-work';
    }

    if (tierLabel) {
      tierLabel.textContent = tierText;
      tierLabel.className = `verdict-tier-badge ${tierClass}`;
    }

    const summaryEl = $('#readinessSummary');
    if (summaryEl) {
      if (latest) {
        const m = latest.metrics;
        const sorted = ['technical', 'structure', 'communication', 'confidence'].sort((a, b) => (m[b] || 50) - (m[a] || 50));
        const topSkill = labels[sorted[0]];
        const weakSkill = labels[sorted[sorted.length - 1]];
        summaryEl.innerHTML = `Strongest domain: <b style="color:#34D399">${topSkill}</b>. Primary focus area: <b style="color:#F3BD72">${weakSkill}</b>.`;
      } else {
        summaryEl.textContent = 'Complete your first practice session to calculate your hiring readiness.';
      }
    }
  }

  /* ══════════════════════════════════════════════════════════════
     FEATURE 2: FOUR EXECUTIVE NUMBERS & SPARKLINES
     ══════════════════════════════════════════════════════════════ */
  const daySet = new Set(all.map(s => new Date(s.createdAt || Date.now()).toDateString()));
  let streak = 0, d = new Date();
  if (!daySet.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (daySet.has(d.toDateString()) && streak < 365) { streak++; d.setDate(d.getDate() - 1); }
  const avg = all.length ? Math.round(all.reduce((s, x) => s + x.metrics.overall, 0) / all.length) : null;
  const weekAgo = Date.now() - 7 * DAY;
  const thisWeek = all.filter(s => (s.createdAt || 0) >= weekAgo).length;
  const delta = (el, v, unit = '') => {
    if (!el || v == null || isNaN(v)) return;
    el.textContent = (v >= 0 ? '▲ +' : '▼ ') + v + unit;
    el.classList.toggle('down', v < 0);
  };

  function countUp(el, to, ms = 900) {
    if (!el) return;
    const t0 = performance.now();
    const step = t => {
      const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(to * e));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  countUp($('#statSessions'), all.length);
  $('#statSessionsNote').textContent = all.length ? `${thisWeek} session${thisWeek === 1 ? '' : 's'} in last 7 days` : 'Your journey starts here';
  if (all.length) delta($('#dSessions'), thisWeek, ' wk');

  if (latest) {
    countUp($('#statScore'), latest.metrics.overall);
    $('#scoreOutOf').textContent = '/ 100';
    $('#statScoreNote').textContent = `Latest: ${latest.role || 'Practice'} (${latest.verdict})`;
    if (prev) delta($('#dScore'), latest.metrics.overall - prev.metrics.overall);

    countUp($('#statAvg'), avg);
    $('#avgOutOf').textContent = '/ 100';
    if (all.length > 1) delta($('#dAvg'), Math.round(all.slice(0, 3).reduce((s, x) => s + x.metrics.overall, 0) / Math.min(3, all.length)) - avg);

    // Mascot chips
    const chipDelta = $('#chipDelta');
    if (chipDelta) chipDelta.textContent = prev ? (latest.metrics.overall - prev.metrics.overall >= 0 ? '+' : '') + (latest.metrics.overall - prev.metrics.overall) : '+0';
    const m = latest.metrics;
    const top = ['communication', 'structure', 'technical', 'confidence', 'clarity'].sort((a, b) => (m[b] || 50) - (m[a] || 50))[0];
    const chipTop = $('#chipTop');
    if (chipTop) chipTop.textContent = (labels[top] || 'Clarity').split(' ')[0];
  }

  countUp($('#statStreak'), streak);
  $('#statStreakNote').textContent = streak ? 'Consistent weekday momentum' : '1 session starts your streak';
  if (streak > 1) delta($('#dStreak'), streak, ' d');

  /* Sparklines */
  function spark(id, vals) {
    const host = $(id); if (!host || vals.length < 2) return;
    const lo = Math.min(...vals), hi = Math.max(...vals), rng = Math.max(1, hi - lo);
    const pts = vals.map((v, i) => [i * 120 / (vals.length - 1), 30 - ((v - lo) / rng) * 24]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const gid = 'sg' + id.replace('#', '');
    host.innerHTML = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34D399" stop-opacity=".3"/><stop offset="1" stop-color="#34D399" stop-opacity="0"/></linearGradient></defs><path d="${line} L120 34 L0 34 Z" fill="url(#${gid})"/><path d="${line}" fill="none" stroke="#34D399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  const lastSessions = chronological.slice(-10);
  spark('#spScore', lastSessions.map(s => s.metrics.overall));
  spark('#spAvg', lastSessions.map((s, i) => Math.round(chronological.slice(0, chronological.length - lastSessions.length + i + 1).reduce((a, x) => a + x.metrics.overall, 0) / (chronological.length - lastSessions.length + i + 1))));
  const perWeek = [0, 1, 2, 3, 4, 5, 6, 7].map(w => all.filter(s => { const a = Date.now() - (w + 1) * 7 * DAY, b = Date.now() - w * 7 * DAY; return s.createdAt >= a && s.createdAt < b; }).length).reverse();
  spark('#spSessions', perWeek.map(v => v + 0.05));
  spark('#spStreak', [1, 2, 2, 3, 3, 4, 5, Math.max(5, streak)].map(v => Math.min(v, Math.max(streak, 1))));

  /* ══════════════════════════════════════════════════════════════
     FEATURE 3: ACTIVE 7-DAY SPRINT TRACKER (DAILY MOMENTUM)
     ══════════════════════════════════════════════════════════════ */
  function renderSprintTracker() {
    const defaultSprint = [
      { day: 1, title: 'STAR Story Banking', desc: 'Draft 5 reusable career stories covering complex debugging, cross-functional conflict, and architectural trade-offs.', tag: 'Foundation' },
      { day: 2, title: 'Metric & Impact Quantification', desc: 'Attach concrete numerical impact (% latency reduction, RPS handled, churn prevented) to every resume project.', tag: 'Impact' },
      { day: 3, title: 'Architecture & Trade-off Drills', desc: 'Practise justifying technology choices (e.g. SQL vs NoSQL, Redis vs Memcached) under interviewer pressure.', tag: 'Technical' },
      { day: 4, title: 'Edge Case & Error Handling', desc: 'Proactively articulate network partitions, race conditions, and graceful degradation before being prompted.', tag: 'Robustness' },
      { day: 5, title: 'Concise 60-Second Elevator Delivery', desc: 'Record yourself explaining your most complex achievement in under 75 seconds without filler words.', tag: 'Pacing' },
      { day: 6, title: 'Timed Live Mock Simulation', desc: 'Complete a full 15-minute voice session on MockMate with Supportive or Challenging persona.', tag: 'Simulation' },
      { day: 7, title: 'FAANG Calibration & Final Polish', desc: 'Review high-scoring model answers and practice the top 3 company-specific values for your target team.', tag: 'Calibration' }
    ];

    const sourceSession = latest || null;
    const roadmapData = (sourceSession && Array.isArray(sourceSession.actions) && sourceSession.actions.length >= 7)
      ? sourceSession.actions
      : defaultSprint;

    const storageKey = sourceSession ? 'mm-roadmap-' + sourceSession.id : 'mm-roadmap-global';
    let completedDays = new Set(read(storageKey, []));

    const sprintList = $('#sprintList');
    if (!sprintList) return;

    function updateSprintUI() {
      const count = completedDays.size;
      const pct = Math.round((count / roadmapData.length) * 100);
      $('#sprintProgressText').textContent = `${count} of ${roadmapData.length} Completed (${pct}%)`;
      $('#sprintBarFill').style.width = `${pct}%`;
    }

    sprintList.innerHTML = roadmapData.map((item, idx) => {
      const dayNum = idx + 1;
      const isDone = completedDays.has(dayNum);
      return `
        <div class="sprint-item ${isDone ? 'completed' : ''}" data-day="${dayNum}">
          <div class="sprint-check-box">
            <i class="bi bi-check-lg" style="display: ${isDone ? 'block' : 'none'};"></i>
          </div>
          <span class="sprint-day-badge">DAY ${dayNum}</span>
          <div class="sprint-content">
            <h5>
              <span class="sprint-title">${esc(item.title)}</span>
              <span class="sprint-tag">${esc(item.tag || 'Sprint')}</span>
            </h5>
            <p>${esc(item.desc)}</p>
          </div>
        </div>
      `;
    }).join('');

    updateSprintUI();

    $$('.sprint-item').forEach(el => {
      el.addEventListener('click', () => {
        const day = Number(el.dataset.day);
        const isDone = el.classList.contains('completed');
        if (isDone) {
          el.classList.remove('completed');
          el.querySelector('.sprint-check-box i').style.display = 'none';
          completedDays.delete(day);
        } else {
          el.classList.add('completed');
          el.querySelector('.sprint-check-box i').style.display = 'block';
          completedDays.add(day);
        }
        write(storageKey, [...completedDays]);
        updateSprintUI();
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     FEATURE 4: 1-CLICK TARGETED PRACTICE FIRE-DRILLS
     ══════════════════════════════════════════════════════════════ */
  function setupTargetedDrills() {
    const keys = ['technical', 'structure', 'communication', 'confidence', 'clarity'];
    let weakest = 'technical';
    if (latest && latest.metrics) {
      weakest = keys.slice().sort((a, b) => (latest.metrics[a] || 50) - (latest.metrics[b] || 50))[0];
    }
    const skillEl = $('#drillWeakestSkill');
    if (skillEl) skillEl.textContent = labels[weakest] || 'Technical Depth';

    const role = latest?.role || 'Software Engineer';

    $('#drillWeakestBtn')?.addEventListener('click', () => {
      const q = new URLSearchParams({
        retry: '1',
        count: '2',
        weak: weakest,
        role: role,
        level: latest?.level || 'Mid-Level',
        type: 'Technical'
      });
      location.href = 'interview.html?' + q.toString();
    });

    $('#drillFireTechnicalBtn')?.addEventListener('click', () => {
      const q = new URLSearchParams({
        role: role,
        level: 'Senior',
        type: 'Technical',
        persona: 'Challenging',
        length: '10'
      });
      location.href = 'interview.html?' + q.toString();
    });

    $('#drillStarBehavioralBtn')?.addEventListener('click', () => {
      const q = new URLSearchParams({
        role: role,
        level: latest?.level || 'Junior (1–3 Yrs)',
        type: 'Behavioral',
        persona: 'Supportive',
        voice: '1',
        length: '10'
      });
      location.href = 'interview.html?' + q.toString();
    });
  }

  /* ══════════════════════════════════════════════════════════════
     FEATURE 5: LONGITUDINAL TREND CHART & 12-WEEK HEATMAP
     ══════════════════════════════════════════════════════════════ */
  let activeMetric = 'overall';
  const tabs = $('#metricTabs');
  if (tabs) {
    tabs.innerHTML = ['overall', 'technical', 'structure', 'communication', 'confidence'].map(k => `
      <button type="button" role="tab" data-k="${k}" class="${k === activeMetric ? 'on' : ''}">
        ${k === 'overall' ? 'Overall' : labels[k].split(' ')[0]}
      </button>
    `).join('');

    tabs.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      activeMetric = b.dataset.k;
      tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      $('#legendName').textContent = labels[activeMetric];
      renderProgressChart();
    });
  }

  function smooth(pts, minY = 20, maxY = 204) {
    if (pts.length < 3) return pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    let dstr = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = clamp(p1[1] + (p2[1] - p0[1]) / 6, minY, maxY);
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = clamp(p2[1] - (p3[1] - p1[1]) / 6, minY, maxY);
      dstr += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[0].toFixed(1)}`;
    }
    return dstr;
  }

  function renderProgressChart() {
    const host = $('#progressChart');
    if (!host) return;
    if (!all.length) {
      host.innerHTML = `<div class="dash-empty-chart"><span>↗</span><b>Your trajectory will appear here</b><p>Complete your first session to build your growth curve.</p><a href="setup.html">Start your first session →</a></div>`;
      return;
    }

    const data = chronological.slice(-10);
    const W = 900, H = 240, L = 42, R = 24, T = 22, B = 36;
    const plotW = W - L - R, plotH = H - T - B;
    const x = i => L + (data.length === 1 ? plotW / 2 : i * plotW / (data.length - 1));
    const y = v => clamp(T + (100 - clamp(v || 50, 0, 100)) * plotH / 100, T, H - B);
    const vals = data.map(s => s.metrics[activeMetric] || 50);
    const pts = vals.map((v, i) => [x(i), y(v)]);
    const line = smooth(pts, T, H - B);
    const area = `${line} L ${x(data.length - 1)} ${H - B} L ${x(0)} ${H - B} Z`;

    const grid = [25, 50, 75, 100].map(v => `
      <line x1="${L}" y1="${y(v)}" x2="${W - R}" y2="${y(v)}" stroke="rgba(52, 211, 153, 0.12)" stroke-dasharray="3 6"/>
      <text x="${L - 10}" y="${y(v) + 4}" text-anchor="end" fill="#78998B" font-size="10" font-family="'JetBrains Mono'">${v}</text>
    `).join('');

    const xl = data.map((s, i) => `
      <text x="${x(i)}" y="${H - 12}" text-anchor="middle" fill="#78998B" font-size="10">
        ${new Date(s.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
      </text>
    `).join('');

    const dots = pts.map((p, i) => `
      <circle class="pt" data-i="${i}" cx="${p[0]}" cy="${p[1]}" r="${i === pts.length - 1 ? 6.5 : 4.5}" fill="#34D399" stroke="#08251A" stroke-width="2.5"/>
    `).join('');

    const hits = pts.map((p, i) => `
      <rect class="hit" data-i="${i}" x="${p[0] - plotW / data.length / 2}" y="${T}" width="${plotW / data.length}" height="${plotH}"/>
    `).join('');

    host.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img">
        <defs>
          <linearGradient id="dashArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#34D399" stop-opacity=".32"/>
            <stop offset="1" stop-color="#34D399" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${grid}${xl}
        <path d="${area}" fill="url(#dashArea)"/>
        <path d="${line}" fill="none" stroke="#34D399" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 8px rgba(52,211,153,0.5))"/>
        ${dots}${hits}
      </svg>
    `;

    const tip = $('#chartTip');
    const svg = host.querySelector('svg');
    if (svg && tip) {
      svg.addEventListener('mousemove', e => {
        const h = e.target.closest('.hit');
        if (!h) { tip.hidden = true; return; }
        const i = +h.dataset.i, s = data[i], r = svg.getBoundingClientRect(), hr = host.getBoundingClientRect();
        tip.hidden = false;
        tip.innerHTML = `<b>${vals[i]}<span> / 100</span></b><span>${esc(s.role || 'Practice')} · ${new Date(s.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>`;
        tip.style.left = (r.left - hr.left + pts[i][0] / W * r.width) + 'px';
        tip.style.top = (r.top - hr.top + pts[i][1] / H * r.height) + 'px';
      });
      svg.addEventListener('mouseleave', () => { tip.hidden = true; });
    }
  }

  /* 12-Week Heatmap */
  function renderHeatmap() {
    const host = $('#heat');
    if (!host) return;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const count = {};
    all.forEach(s => { const k = new Date(s.createdAt).toDateString(); count[k] = (count[k] || 0) + 1; });
    const start = new Date(today);
    start.setDate(start.getDate() - (12 * 7 - 1) - today.getDay());
    let html = '', total = 0;
    for (let i = 0; i < 12 * 7 + today.getDay() + 1; i++) {
      const day = new Date(start); day.setDate(start.getDate() + i);
      if (day > today) { html += '<i style="visibility:hidden"></i>'; continue; }
      let c = count[day.toDateString()] || 0;
      total += c;
      html += `<i data-l="${Math.min(4, c)}" title="${day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${c} session${c === 1 ? '' : 's'}"></i>`;
    }
    host.innerHTML = html;
    $('#activityChip').textContent = `${total} SESSIONS · 12 WEEKS`;
  }

  /* Skill Bars */
  function renderSkillBars() {
    const host = $('#skillBars');
    if (!host) return;
    if (!latest) {
      host.innerHTML = '<div class="dash-empty-inline">Your skill snapshot will appear after your first practice session.</div>';
      return;
    }
    const m = latest.metrics;
    const keys = ['technical', 'structure', 'communication', 'confidence', 'clarity'];
    host.innerHTML = keys.map(k => {
      const val = m[k] || 75;
      return `
        <div class="dash-skill-row">
          <span class="dash-skill-label">${labels[k]}</span>
          <div class="dash-skill-track">
            <div class="dash-skill-fill" data-w="${val}"></div>
          </div>
          <span class="dash-skill-value">${val}</span>
        </div>
      `;
    }).join('');
    setTimeout(() => host.querySelectorAll('.dash-skill-fill').forEach(f => f.style.width = f.dataset.w + '%'), 150);
  }

  /* ══════════════════════════════════════════════════════════════
     FEATURE 6: CANDIDATE STUDY VAULT (QUESTIONS & MODEL ANSWERS)
     ══════════════════════════════════════════════════════════════ */
  function renderStudyVault() {
    const vaultList = $('#vaultList');
    if (!vaultList) return;

    // Collect questions across all sessions
    let vaultItems = [];
    all.forEach(s => {
      (s.answers || []).forEach((a, idx) => {
        if (a && a.q) {
          vaultItems.push({
            q: a.q,
            a: a.a || '(No candidate answer recorded)',
            role: s.role || 'Software Engineer',
            type: s.type || 'Technical',
            score: s.metrics.overall || 78,
            model_answer: a.model_answer || `When addressing this prompt, begin by establishing the business and latency constraints. State your chosen technical stack, detail the decoupling or caching architecture implemented, and conclude with verified percentage improvements in system reliability.`
          });
        }
      });
    });

    // Default starter vault questions if brand new user
    if (!vaultItems.length) {
      vaultItems = [
        {
          q: 'Walk me through a complex technical challenge you faced recently. How did you resolve it?',
          a: 'We had a database latency spike during peak morning checkouts. I isolated missing compound indexes on user_id and added Redis caching.',
          role: 'Software Engineer',
          type: 'Technical',
          score: 85,
          model_answer: 'In my previous production system, API response times degraded past 4 seconds under peak morning traffic. I instrumented distributed tracing, isolated the critical path database bottleneck, and implemented read-through Redis caching alongside compound indexes on query predicates. As a result, p99 latency dropped by 72% to sub-350ms.'
        },
        {
          q: 'Describe a situation where you disagreed with a senior engineer or product manager on architectural direction.',
          a: 'A teammate proposed rewriting our reporting engine in Go. I suggested testing Python multiprocessing first and found our bottleneck was database I/O, not CPU.',
          role: 'Software Engineer',
          type: 'Behavioral',
          score: 88,
          model_answer: 'A senior engineer recommended rewriting our core reporting engine from Python to Go to improve throughput. While Go offered raw compute speed, our milestone was 3 weeks away. I proposed a 2-day proof of concept benchmarking Cython and database query profiling first. We discovered 85% of time was spent on database I/O, optimized the SQL queries and connection pools instead, achieving a 4x throughput improvement without rewrite risk.'
        },
        {
          q: 'How do you structure reusable UI components and ensure consistency across platforms?',
          a: 'I establish an atomic design system with centralized theme tokens for typography and spacing, with TypeScript props.',
          role: 'Frontend Developer',
          type: 'Technical',
          score: 80,
          model_answer: 'I establish an atomic design system with centralized theme tokens for typography, spacing, and color palettes. Every component adheres to strict single-responsibility principles and exposes declarative props with TypeScript interfaces. I write snapshot and integration tests with React Testing Library and document each component in Storybook to guarantee cross-platform consistency.'
        }
      ];
    }

    let activeFilter = 'all';
    let searchQuery = '';

    function filterVault() {
      const qLower = searchQuery.toLowerCase().trim();
      const filtered = vaultItems.filter(item => {
        const matchesFilter =
          activeFilter === 'all' ||
          (activeFilter === 'tech' && /technical|system|algo|code/i.test(item.type)) ||
          (activeFilter === 'behavioral' && /behavioral|conflict|star|leadership/i.test(item.type)) ||
          (activeFilter === 'weak' && item.score < 80);

        const matchesSearch =
          !qLower ||
          item.q.toLowerCase().includes(qLower) ||
          item.a.toLowerCase().includes(qLower) ||
          item.role.toLowerCase().includes(qLower);

        return matchesFilter && matchesSearch;
      });

      $('#vaultCountBadge').textContent = `${filtered.length} questions`;

      if (!filtered.length) {
        vaultList.innerHTML = `<div class="dash-empty-inline">No questions found matching your filter or search criteria.</div>`;
        return;
      }

      vaultList.innerHTML = filtered.map((item, idx) => `
        <div class="vault-card" data-idx="${idx}">
          <div class="vault-header">
            <div class="vault-q-title">
              <span class="vault-seq-num">#${String(idx + 1).padStart(2, '0')}</span>
              <span class="vault-tag">${esc(item.type)}</span>
              <span>${esc(item.q)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:12px;">
              <span class="vault-score-badge">${item.score}%</span>
              <i class="bi bi-chevron-down" style="color:#779388;transition:transform 0.2s;"></i>
            </div>
          </div>
          <div class="vault-body">
            <h6 style="color:#9BB4A9;font-size:0.75rem;text-transform:uppercase;margin:0 0 6px;">Your Recorded Answer:</h6>
            <div class="vault-user-answer">"${esc(item.a)}"</div>
            <div class="vault-model-answer">
              <h6><i class="bi bi-stars"></i> Staff Engineer Model Answer:</h6>
              ${esc(item.model_answer)}
            </div>
          </div>
        </div>
      `).join('');

      // Accordion toggle
      $$('.vault-header', vaultList).forEach(hdr => {
        hdr.addEventListener('click', () => {
          const card = hdr.closest('.vault-card');
          card.classList.toggle('open');
        });
      });
    }

    filterVault();

    // Filters click
    $$('.vault-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        $$('.vault-filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        activeFilter = btn.dataset.filter;
        filterVault();
      });
    });

    // Search input
    $('#vaultSearchInput')?.addEventListener('input', e => {
      searchQuery = e.target.value;
      filterVault();
    });
  }

  /* ══════════════════════════════════════════════════════════════
     FEATURE 7: RECENT PRACTICE SESSIONS (WITH FAANG VERDICTS)
     ══════════════════════════════════════════════════════════════ */
  function renderRecentSessions() {
    const host = $('#recentSessions');
    if (!host) return;
    if (!all.length) {
      host.textContent = 'Your completed sessions and feedback reports will show up here.';
      host.classList.add('dash-empty-inline');
      return;
    }

    host.innerHTML = all.slice(0, 8).map((s, idx) => {
      const o = s.metrics.overall;
      const verdict = s.verdict || (o >= 85 ? 'STRONG HIRE' : o >= 75 ? 'HIRE' : o >= 65 ? 'LEAN HIRE' : 'NEEDS PRACTICE');

      const vClass =
        verdict === 'STRONG HIRE' ? 'verdict-strong' :
        verdict === 'HIRE' ? 'verdict-hire' :
        verdict === 'LEAN HIRE' ? 'verdict-lean' : 'verdict-needs-work';

      const role = esc(s.role || 'Software Engineer');
      const level = esc(s.level || 'Practice');
      const type = esc(String(s.type || 'Technical').replace(/[-_]/g, ' '));
      const dateStr = new Date(s.createdAt || Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      const answerCount = Number(s.answers?.length || 0);
      const link = s.id ? `feedback.html?session=${encodeURIComponent(s.id)}` : 'feedback.html';

      return `
        <div class="dash-recent-item">
          <span class="dash-seq-num">#${String(idx + 1).padStart(2, '0')}</span>
          <div class="dash-recent-main">
            <b>${role} · ${type} <span class="verdict-tier-badge ${vClass}" style="margin-left:8px;font-size:0.65rem;padding:2px 8px;">${verdict}</span></b>
            <span>${level} · ${dateStr} · ${answerCount} answer${answerCount === 1 ? '' : 's'} audited</span>
          </div>
          <div class="dash-recent-score">${o}<small>/100</small></div>
          <a class="dash-report-link" href="${link}">View Report ↗</a>
        </div>
      `;
    }).join('');
  }

  /* ───── Render Pipeline ───── */
  renderReadinessGauge();
  renderSprintTracker();
  setupTargetedDrills();
  renderProgressChart();
  renderHeatmap();
  renderSkillBars();
  renderStudyVault();
  renderRecentSessions();

  /* Nav mid active state on scroll */
  if ('IntersectionObserver' in window) {
    const links = [...document.querySelectorAll('.dash-nav-mid a')];
    const observer = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
        }
      });
    }, { rootMargin: '-40% 0px -55% 0px' });

    ['readiness', 'sprint', 'drills', 'analytics', 'vault', 'history'].forEach(id => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
  }
})());
