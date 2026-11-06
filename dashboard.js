((async () => {
  'use strict';

  const USE_DEMO = false;

  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const read = (key, fallback) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (_) { return fallback; } };
  const write = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {} };
  const clamp = (n, a = 30, b = 98) => Math.max(a, Math.min(b, n));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const DAY = 86400000;

  /* ── real-session scoring fallback ── */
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
    const clarity = clamp(Math.round(comm * .55 + structure * .45));
    return {
      communication: comm,
      structure,
      technical,
      confidence,
      clarity,
      overall: Math.round((comm + structure + technical + confidence + clarity) / 5)
    };
  }

  /* ── helper to wait for supabase ── */
  async function waitForSupabaseClient() {
    if (window.mockmateSupabase) return window.mockmateSupabase;
    for (let i = 0; i < 20; i++) {
      await new Promise(r => setTimeout(r, 80));
      if (window.mockmateSupabase) return window.mockmateSupabase;
    }
    return window.mockmateSupabase || null;
  }

  let sessions = [];
  let isDemo = false;
  let dashboardLoadError = null;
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
        .order('created_at', { ascending: true })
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
        // Fetch candidate answers
        const { data: answersData } = await client
          .from('session_answers')
          .select('session_id, question_index, q, a, mode, created_at')
          .in('session_id', sessionIds)
          .order('question_index', { ascending: true });
        answerRows = answersData || [];

        // Fetch saved evaluations from Supabase
        const { data: evalsData } = await client
          .from('session_evaluations')
          .select('session_id, overall, communication, structure, technical, confidence, clarity, actions, summary')
          .in('session_id', sessionIds);
        evalRows = evalsData || [];
      }

      const answersBySession = new Map();
      answerRows.forEach(row => {
        const list = answersBySession.get(row.session_id) || [];
        list.push({ q: row.q, a: row.a, mode: row.mode, questionIndex: row.question_index, createdAt: Date.parse(row.created_at) });
        answersBySession.set(row.session_id, list);
      });

      const evalsBySession = new Map();
      evalRows.forEach(row => {
        evalsBySession.set(row.session_id, {
          overall: row.overall,
          communication: row.communication,
          structure: row.structure,
          technical: row.technical,
          confidence: row.confidence,
          clarity: row.clarity || Math.round(row.communication * 0.55 + row.structure * 0.45),
          actions: row.actions,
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
          createdAt: Date.parse(row.created_at),
          answers: answersBySession.get(row.id) || [],
          metrics: evalsBySession.get(row.id) || null
        }));
        write('mm-sessions', sessions);
        console.log(`[MockMate] Dashboard loaded ${sessions.length} sessions directly from Supabase`);
      }
    }
  } catch (error) {
    console.warn('[MockMate] Supabase dashboard load warning:', error.message);
  }

  // Fallback to localStorage if Supabase returned 0 sessions or client was offline
  if (!sessions.length) {
    const local = read('mm-sessions', []);
    if (Array.isArray(local) && local.length) {
      sessions = local;
      console.log(`[MockMate] Dashboard loaded ${sessions.length} sessions from local cache`);
    }
  }

  const all = sessions.map(s => ({ ...s, metrics: s.metrics || score(s) }));
  const latest = all[all.length - 1];
  const prev = all[all.length - 2];

  const labels = {
    overall: 'Overall performance',
    communication: 'Communication',
    structure: 'Answer structure',
    technical: 'Technical explanation',
    confidence: 'Confidence',
    clarity: 'Clarity'
  };

  /* ── header / hero ── */
  const user = read('mm-user', {});
  let displayName = authenticatedName || ((user && (user.name || user.fullName)) ? String(user.name || user.fullName).trim().split(/\s+/)[0] : '');
  if (displayName) {
    $('#welcomeTitle').innerHTML = `Welcome back, <em>${esc(displayName)}.</em>`;
    $('#avatar').textContent = displayName[0].toUpperCase();
  }
  if (latest) {
    $('#welcomeSub').textContent = 'Every practice session is a step forward. See your growth, find your next focus, and build skills that last.';
  } else if (!all.length) {
    $('#welcomeSub').textContent = 'Welcome! Start your first mock interview to get an in-depth score and feedback report.';
  }

  /* ── numbers ── */
  const daySet = new Set(all.map(s => new Date(s.createdAt || Date.now()).toDateString()));
  let streak = 0, d = new Date();
  if (!daySet.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (daySet.has(d.toDateString()) && streak < 365) { streak++; d.setDate(d.getDate() - 1); }
  const avg = all.length ? Math.round(all.reduce((s, x) => s + x.metrics.overall, 0) / all.length) : null;
  const weekAgo = Date.now() - 7 * DAY;
  const thisWeek = all.filter(s => (s.createdAt || 0) >= weekAgo).length;
  const delta = (el, v, unit = '') => { if (v == null || isNaN(v)) return; el.textContent = (v >= 0 ? '▲ +' : '▼ ') + v + unit; el.classList.toggle('down', v < 0); };

  function countUp(el, to, ms = 900) {
    if (!el) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = String(to); return; }
    const t0 = performance.now();
    const step = t => { const p = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - p, 3); el.textContent = String(Math.round(to * e)); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  countUp($('#statSessions'), all.length);
  $('#statSessionsNote').textContent = all.length ? `${thisWeek} in the last 7 days` : 'Your journey starts here';
  if (all.length) delta($('#dSessions'), thisWeek, ' wk');
  if (latest) {
    countUp($('#statScore'), latest.metrics.overall);
    $('#scoreOutOf').textContent = '/ 100';
    $('#statScoreNote').textContent = 'Your most recent practice score';
    if (prev) delta($('#dScore'), latest.metrics.overall - prev.metrics.overall);
    countUp($('#statAvg'), avg);
    $('#avgOutOf').textContent = '/ 100';
    if (all.length > 1) delta($('#dAvg'), Math.round(all.slice(-3).reduce((s, x) => s + x.metrics.overall, 0) / Math.min(3, all.length)) - avg);
    $('#chipDelta').textContent = prev ? (latest.metrics.overall - prev.metrics.overall >= 0 ? '+' : '') + (latest.metrics.overall - prev.metrics.overall) : '+0';
    const m = latest.metrics, top = ['communication', 'structure', 'technical', 'confidence', 'clarity'].sort((a, b) => m[b] - m[a])[0];
    $('#chipTop').textContent = labels[top].split(' ')[0];
  }
  countUp($('#statStreak'), streak);
  $('#statStreakNote').textContent = streak ? 'Keep your momentum going' : 'One session can start it';
  if (streak > 1) delta($('#dStreak'), streak, ' d');

  /* ── sparklines ── */
  function spark(id, vals) {
    const host = $(id); if (!host || vals.length < 2) return;
    const lo = Math.min(...vals), hi = Math.max(...vals), rng = Math.max(1, hi - lo);
    const pts = vals.map((v, i) => [i * 120 / (vals.length - 1), 30 - ((v - lo) / rng) * 24]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const gid = 'sg' + id.replace('#', '');
    host.innerHTML = `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34d399" stop-opacity=".28"/><stop offset="1" stop-color="#34d399" stop-opacity="0"/></linearGradient></defs><path d="${line} L120 34 L0 34 Z" fill="url(#${gid})"/><path d="${line}" fill="none" stroke="#45dca2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  }
  const last = all.slice(-10);
  spark('#spScore', last.map(s => s.metrics.overall));
  spark('#spAvg', last.map((s, i) => Math.round(all.slice(0, all.length - last.length + i + 1).reduce((a, x) => a + x.metrics.overall, 0) / (all.length - last.length + i + 1))));
  const perWeek = [0, 1, 2, 3, 4, 5, 6, 7].map(w => all.filter(s => { const a = Date.now() - (w + 1) * 7 * DAY, b = Date.now() - w * 7 * DAY; return s.createdAt >= a && s.createdAt < b; }).length).reverse();
  spark('#spSessions', perWeek.map(v => v + 0.01 * Math.random()));
  spark('#spStreak', [1, 2, 2, 3, 3, 4, 5, Math.max(5, streak)].map(v => Math.min(v, Math.max(streak, 1)) ));

  /* ── progress chart with tabs + hover tooltip ── */
  let metric = 'overall';
  const tabs = $('#metricTabs');
  tabs.innerHTML = ['overall', 'communication', 'structure', 'technical', 'confidence'].map(k => `<button type="button" role="tab" data-k="${k}" class="${k === metric ? 'on' : ''}">${k === 'overall' ? 'Overall' : labels[k].split(' ')[0]}</button>`).join('');
  tabs.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    metric = b.dataset.k;
    tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    $('#legendName').textContent = labels[metric];
    renderChart();
  });
  const emptyChart = '<div class="dash-empty-chart"><span>↗</span><b>Your progress will appear here</b><p>Complete your first mock interview to create your starting point. Keep practising to see your trend.</p><a href="setup.html">Start your first session →</a></div>';

  function smooth(pts) {
    if (pts.length < 3) return pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    let dstr = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      dstr += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[0].toFixed(1)}, ${p2[0].toFixed(1)} ${p2[0].toFixed(1)}`;
    }
    return dstr;
  }

  function renderChart() {
    const host = $('#progressChart');
    if (!all.length) { host.innerHTML = emptyChart; return; }
    const data = all.slice(-10), W = 900, H = 260, L = 42, R = 24, T = 22, B = 36, plotW = W - L - R, plotH = H - T - B;
    const x = i => L + (data.length === 1 ? plotW / 2 : i * plotW / (data.length - 1));
    const lo = 20, y = v => T + (100 - (v || 50)) * plotH / 100;
    const vals = data.map(s => s.metrics[metric] || 50);
    const pts = vals.map((v, i) => [x(i), y(v)]);
    const line = smooth(pts), area = `${line} L ${x(data.length - 1)} ${H - B} L ${x(0)} ${H - B} Z`;
    const grid = [25, 50, 75, 100].map(v => `<line x1="${L}" y1="${y(v)}" x2="${W - R}" y2="${y(v)}" stroke="#d7f8e9" stroke-opacity=".10" stroke-dasharray="3 6"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end" fill="#78998b" font-size="11">${v}</text>`).join('');
    const xl = data.map((s, i) => `<text x="${x(i)}" y="${H - 12}" text-anchor="middle" fill="#78998b" font-size="10">${new Date(s.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</text>`).join('');
    const dots = pts.map((p, i) => `<circle class="pt" data-i="${i}" cx="${p[0]}" cy="${p[1]}" r="${i === pts.length - 1 ? 6.5 : 4.5}" fill="#4be0a5" stroke="#08251a" stroke-width="3"/>`).join('');
    const hits = pts.map((p, i) => `<rect class="hit" data-i="${i}" x="${p[0] - plotW / data.length / 2}" y="${T}" width="${plotW / data.length}" height="${plotH}"/>`).join('');
    host.querySelector('svg')?.remove();
    host.querySelector('.dash-empty-chart')?.remove();
    host.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${labels[metric]} across saved practice sessions"><defs><linearGradient id="dashArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34d399" stop-opacity=".30"/><stop offset="1" stop-color="#34d399" stop-opacity="0"/></linearGradient></defs>${grid}${xl}<path d="${area}" fill="url(#dashArea)"/><path d="${line}" fill="none" stroke="#45dca2" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 0 7px #34d39966)" pathLength="1" id="chartLine"/>${dots}${hits}</svg>`);
    const ln = $('#chartLine');
    if (ln && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      ln.style.strokeDasharray = '1';
      ln.style.strokeDashoffset = '1';
      ln.getBoundingClientRect();
      ln.style.transition = 'stroke-dashoffset 1.2s ease';
      ln.style.strokeDashoffset = '0';
    }
    const tip = $('#chartTip'), svg = host.querySelector('svg');
    svg.addEventListener('mousemove', e => {
      const h = e.target.closest('.hit');
      if (!h) { tip.hidden = true; return; }
      const i = +h.dataset.i, s = data[i], r = svg.getBoundingClientRect(), hr = host.getBoundingClientRect();
      tip.hidden = false;
      tip.innerHTML = `<b>${vals[i]}<span> / 100</span></b><span>${esc(s.role || 'Mock interview')} · ${new Date(s.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>`;
      tip.style.left = (r.left - hr.left + pts[i][0] / W * r.width) + 'px';
      tip.style.top = (r.top - hr.top + pts[i][1] / H * r.height) + 'px';
    });
    svg.addEventListener('mouseleave', () => { tip.hidden = true; });
  }

  /* ── skill snapshot ── */
  function renderSkills() {
    const host = $('#skillBars');
    if (!latest) { host.innerHTML = '<div class="dash-empty-inline">Your skill snapshot will appear after your first practice session.</div>'; return; }
    const m = latest.metrics, tips = { communication: 'Lead with the main point and use a specific example.', structure: 'Organise answers with Situation → Task → Action → Result.', technical: 'Name the tools, reasoning and trade-offs.', confidence: 'Pause instead of filling silence with hesitation words.', clarity: 'Keep each sentence focused on one idea.' };
    const keys = ['communication', 'structure', 'technical', 'confidence', 'clarity'];
    const low = keys.slice().sort((a, b) => (m[a] || 50) - (m[b] || 50))[0], top = keys.slice().sort((a, b) => (m[b] || 50) - (m[a] || 50))[0];
    host.innerHTML = keys.map(k => `<div class="dash-skill-row"><span class="dash-skill-label">${labels[k]}${k === top ? '<span class="skill-tag">TOP</span>' : k === low ? '<span class="skill-tag low">FOCUS</span>' : ''}</span><div class="dash-skill-track"><div class="dash-skill-fill${k === low ? ' low' : ''}" data-w="${m[k] || 50}"></div></div><span class="dash-skill-value">${m[k] || 50}</span><span class="dash-skill-hint">${tips[k]}</span></div>`).join('');
    requestAnimationFrame(() => requestAnimationFrame(() => host.querySelectorAll('.dash-skill-fill').forEach(f => f.style.width = f.dataset.w + '%')));
  }

  function renderFocus() {
    const host = $('#nextFocus'); if (!latest) return;
    const keys = ['communication', 'structure', 'technical', 'confidence', 'clarity'];
    const weakest = keys.slice().sort((a, b) => (latest.metrics[a] || 50) - (latest.metrics[b] || 50))[0];
    const scoreVal = latest.metrics[weakest] || 50;
    const advice = {
      communication: ['Make your first sentence count', 'Start with a one-line answer, add one example, and stop when the point is clear.'],
      structure: ['Give every answer a clear shape', 'Use Situation, Task, Action and Result. Finish by explaining what changed.'],
      technical: ['Explain the why, not just the what', 'Name the tool, the constraint, one alternative and why your choice made sense.'],
      confidence: ['Replace filler with a pause', 'Record a 60-second answer. Take a breath before each new idea and avoid rushing.'],
      clarity: ['Make one point at a time', 'Use shorter sentences, define jargon and end with a clear takeaway.']
    };
    host.innerHTML = `<div class="dash-focus-number">01</div><span class="coach-tag">LOWEST CURRENT ESTIMATE · ${scoreVal}/100</span><h3>${advice[weakest][0]}</h3><p>${advice[weakest][1]}</p><a class="dash-text-link" href="setup.html">Practise this skill →</a>`;
  }

  function renderGoal() {
    const goal = 5, n = Math.min(thisWeek, goal);
    $('#goalNum').textContent = `${n}/${goal}`;
    $('#goalNote').textContent = n >= goal ? 'Goal reached — brilliant consistency!' : `${goal - n} more session${goal - n === 1 ? '' : 's'} to hit this week’s goal.`;
    requestAnimationFrame(() => requestAnimationFrame(() => { $('#goalRing').style.strokeDashoffset = String(201 - 201 * n / goal); }));
  }

  /* ── activity heatmap (12 weeks) ── */
  function renderHeat() {
    const host = $('#heat'), today = new Date(); today.setHours(0, 0, 0, 0);
    const count = {};
    all.forEach(s => { const k = new Date(s.createdAt).toDateString(); count[k] = (count[k] || 0) + 1; });
    const start = new Date(today); start.setDate(start.getDate() - (12 * 7 - 1) - today.getDay());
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

  /* ── recent sessions (links to feedback page) ── */
  function renderRecent() {
    const host = $('#recentSessions');
    if (!all.length) {
      host.textContent = 'Your completed sessions and feedback reports will show up here.';
      host.classList.add('dash-empty-inline');
      return;
    }
    host.innerHTML = all.slice().reverse().slice(0, 8).map(s => {
      const o = s.metrics.overall, g = o >= 80 ? ['EXCELLENT', ''] : o >= 68 ? ['GOOD', ''] : ['KEEP GOING', 'mid'];
      const role = esc(s.role || 'Mock interview');
      const type = esc(String(s.type || 'practice').replace(/[-_]/g, ' '));
      const dateStr = new Date(s.createdAt || Date.now()).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      const answerCount = Number(s.answers?.length || 0);
      const link = s.id ? `feedback.html?session=${encodeURIComponent(s.id)}` : 'feedback.html';
      return `<div class="dash-recent-item">
        <div class="dash-recent-main">
          <b>${role} · ${type}<span class="dash-grade ${g[1]}">${g[0]}</span></b>
          <span>${dateStr} · ${answerCount} answer${answerCount === 1 ? '' : 's'} reviewed</span>
        </div>
        <div class="dash-recent-score">${o}<small>/100</small></div>
        <a class="dash-report-link" href="${link}">View feedback ↗</a>
      </div>`;
    }).join('');
  }

  renderChart();
  renderSkills();
  renderFocus();
  renderGoal();
  renderHeat();
  renderRecent();

  /* ── gentle reveal on scroll + active nav pill ── */
  const blocks = document.querySelectorAll('.dash-stat,.dash-panel,.dash-footer');
  blocks.forEach(b => b.classList.add('rv'));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .08 });
    blocks.forEach((b, i) => { b.style.transitionDelay = (i % 4) * 60 + 'ms'; io.observe(b); });
    const links = [...document.querySelectorAll('.dash-nav-mid a')];
    const so = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-40% 0px -55% 0px' });
    ['progress', 'skills', 'skill-coach', 'history'].forEach(id => { const el = document.getElementById(id); if (el) so.observe(el); });
  } else blocks.forEach(b => b.classList.add('in'));
})());
