/* MockMate AI mascot — bundled voice + lightweight animation.
   Uses the included recording so playback does not depend on system/browser TTS voices.
   Voice is a playful, high-pitched cartoon style; it is not an imitation of a specific actor/character.
*/
(() => {
  'use strict';
  const stage = document.querySelector('.ab-stage');
  const btn = document.getElementById('voiceBtn') || document.createElement('button'); // login page has no button: Mascot just speaks
  if (!stage) return;

  const label = document.getElementById('voiceLabel');
  const mouth = stage.querySelector('.b-mouth');
  const words = [...stage.querySelectorAll('.bubble .w')];
  const bot = stage.querySelector('.bot');
  const LINE = "Hi! I'm Mascot! Welcome to MockMate AI!";
  const isLoginPage = /(?:^|\/)login\.html$/i.test(window.location.pathname) || /login/i.test(document.title);
  // Use the user's exact 3.7-second recording on login; keep the original greeting for register.
  const audio = new Audio(isLoginPage ? 'audio/login-greeting.ogg' : 'audio/mascot-greeting.mp3');
  audio.preload = 'auto';
  audio.volume = 1;
  let speaking = false;
  let rafId = 0;
  let lastWord = -1;

  // ── VOICE MODE ─────────────────────────────────────────────────────────────
  // 'ai'        → Mascot is read aloud by the browser's AI/neural voice (login page)
  // 'recording' → plays your own recording (audio/login-greeting.ogg) instead
  const VOICE = 'ai';
  const AI_LINE = "Hello, I'm Mascot! Welcome to MockMate AI.";
  const synth = window.speechSynthesis;
  const ttsOk = !!(synth && window.SpeechSynthesisUtterance);
  const useAI = () => isLoginPage && VOICE === 'ai' && ttsOk;
  let aiTimers = [], aiMouth = 0, aiPending = false, aiToken = 0;

  const safeStore = {
    get(store, key) { try { return store.getItem(key); } catch (_) { return null; } },
    set(store, key, value) { try { store.setItem(key, value); } catch (_) {} },
    del(store, key) { try { store.removeItem(key); } catch (_) {} }
  };

  // Login recording ("Hello, I'm Mascot! Welcome to MockMate AI"): exact word start times (seconds)
  // measured from the audio, plus its loudness curve (20 ms steps) so text, mouth and voice stay in sync.
  const WORD_START = [0.18, 0.58, 0.80, 1.36, 2.02, 2.22, 2.80];
  const LEAD = 0.06;
  const ENV = [0,0,0,0,0,0,0,0,0,0.34,0.74,0.81,0.82,0.76,0.75,0.63,0.62,0.85,0.76,0.62,0.86,0.75,0.71,0.92,0.98,0.95,0.81,0.76,0.62,0.54,0.49,0.52,0.53,0.60,0.70,0.79,0.72,0.37,0.38,0.47,0.52,0.60,0.64,0.66,0.62,0.66,0.71,0.64,0.60,0.66,0.69,0.77,0.79,0.79,0.77,0.70,0.78,0.78,0.78,0.64,0.23,0.09,0.10,0.12,0.16,0,0.14,0.10,0.09,0.35,0.51,1,1,1,1,1,1.00,1,1,0.85,0.15,0.01,0.12,0.00,0.35,0.67,0.64,0.74,0.96,0.96,0.91,0.70,0.41,0.29,0.20,0.21,0,0,0,0,0,0.10,0.43,0.44,0.37,0.52,0.51,0.46,0.37,0.40,0.37,0.37,0.25,0.31,0.92,1,0.81,0.48,0.34,0.49,0.70,0.71,0.59,0.52,0.53,0.53,0.54,0.69,0.76,0.58,0.35,0.41,0.40,0.51,0.36,0.30,0.59,0.61,0.66,0.71,0.62,0.65,0.72,0.69,0.75,0.75,0.65,0.53,0.26,0.23,0.31,0.35,0.33,0.43,0.60,0.44,0.40,0.37,0.78,1,1,1,1,1,0.86,0.83,0.84,0.70,0.72,0.80,0.70,0.72,0.67,0.51,0.26,0.10,0,0.14,0.06,0.05,0.01,0.03,0.06,0.11,0.13];
  // Approximate word positions across the bundled greeting recording (register page).
  const wordWeights = words.map(w => Math.max(2, (w.textContent || '').length));
  const weightTotal = wordWeights.reduce((a, b) => a + b, 0);
  const wordEnds = [];
  let cumulative = 0;
  wordWeights.forEach(weight => { cumulative += weight / weightTotal; wordEnds.push(cumulative); });

  function lightWord(index) {
    if (index === lastWord) return;
    lastWord = index;
    words.forEach((word, i) => word.classList.toggle('on', i === index));
  }
  function setMouth(value) {
    if (mouth) mouth.style.setProperty('--mouth-open', value.toFixed(2));
  }
  let playedOnce = false;
  function updateButton(active) {
    if (active) playedOnce = true;
    stage.classList.toggle('live', active);
    btn.classList.toggle('speaking', active);
    btn.classList.remove('hint');
    if (label) label.textContent = active ? 'Stop Mascot' : 'Hear Mascot';
    btn.setAttribute('aria-label', active ? 'Stop mascot voice' : 'Play mascot greeting');
  }
  function finish() {
    speaking = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    lightWord(-1);
    if (mouth) mouth.style.removeProperty('--mouth-open');
    updateButton(false);
  }
  function stop() {
    if (ttsOk) { synth.cancel(); clearAI(); }
    audio.pause();
    try { audio.currentTime = 0; } catch (_) {}
    finish();
  }
  function animateMouth() {
    if (!speaking) return;
    if (isLoginPage && words.length === WORD_START.length) {
      const now = audio.currentTime;
      let idx = -1;
      WORD_START.forEach((start, k) => { if (now + LEAD >= start) idx = k; });
      lightWord(idx);
      const e = ENV[Math.min(ENV.length - 1, Math.floor(now / 0.02))] || 0;
      setMouth(Math.max(0.1, Math.min(1, 0.12 + e * 1.05)));
      rafId = requestAnimationFrame(animateMouth);
      return;
    }
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 4;
    const progress = Math.min(0.999, audio.currentTime / duration);
    const wordIndex = wordEnds.findIndex(end => progress <= end);
    lightWord(wordIndex < 0 ? words.length - 1 : wordIndex);
    // Smoothly vary the mouth opening while the audio is playing, with small pauses between phrases.
    const t = audio.currentTime;
    const pause = (t > 1.0 && t < 1.18) || (t > 1.75 && t < 1.95) || (t > 2.65 && t < 2.82);
    const openness = pause ? 0.12 : 0.18 + (0.5 + 0.5 * Math.sin(t * 17.5)) * (0.38 + 0.28 * Math.abs(Math.sin(t * 6.1)));
    setMouth(openness);
    rafId = requestAnimationFrame(animateMouth);
  }

  /* ── AI voice (browser speech synthesis, best available neural voice) ── */
  function pickVoice() {
    const list = (synth.getVoices() || []).filter(v => /^en/i.test(v.lang));
    if (!list.length) return null;
    const rank = [/Aria|Jenny|Ana|Samantha|Zira|Female|Karen|Moira/i, /Neural|Online|Natural/i, /Google US English|Google UK English/i];
    for (const re of rank) { const v = list.find(x => re.test(x.name)); if (v) return v; }
    return list.find(v => /en-US/i.test(v.lang)) || list[0];
  }
  function clearAI() { aiTimers.forEach(clearTimeout); aiTimers = []; clearInterval(aiMouth); aiMouth = 0; }
  // resolves 'ok' | 'blocked' | 'unsupported'
  function speakAI() {
    return new Promise(resolve => {
      let voices = synth.getVoices();
      const go = () => {
        synth.cancel(); clearAI();
        const u = new SpeechSynthesisUtterance(AI_LINE);
        const v = pickVoice();
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
        u.rate = 0.72; u.pitch = 2; u.volume = 1;
        // where each on-screen word starts inside AI_LINE
        let cur = 0;
        const starts = words.map(w => { const t = (w.textContent || '').trim(); const i = AI_LINE.indexOf(t, cur); if (i >= 0) cur = i + t.length; return i < 0 ? cur : i; });
        const wordAt = ci => { let k = 0; starts.forEach((st, i) => { if (ci >= st) k = i; }); return k; };
        let started = false, gotBoundary = false, t0 = 0;
        u.onstart = () => {
          started = true; t0 = performance.now(); speaking = true; lastWord = -1; updateButton(true);
          aiMouth = setInterval(() => {
            const t = (performance.now() - t0) / 1000;
            setMouth(0.2 + (0.5 + 0.5 * Math.sin(t * 17.5)) * (0.38 + 0.28 * Math.abs(Math.sin(t * 6.1))));
          }, 55);
          // voices without word-boundary events: light words by their share of the sentence
          aiTimers.push(setTimeout(() => {
            if (gotBoundary || !speaking) return;
            const total = 3.3 / u.rate, el = (performance.now() - t0) / 1000;
            starts.forEach((st, i) => { const at = (st / AI_LINE.length) * total; aiTimers.push(setTimeout(() => speaking && lightWord(i), Math.max(0, (at - el) * 1000))); });
          }, 350));
          resolve('ok');
        };
        u.onboundary = e => { if (e.name && e.name !== 'word') return; gotBoundary = true; lightWord(wordAt(e.charIndex || 0)); };
        u.onend = () => { clearAI(); safeStore.set(sessionStorage, 'mm-greeted', '1'); finish(); };
        u.onerror = () => { clearAI(); if (started) finish(); else resolve('blocked'); };
        synth.speak(u);
        aiTimers.push(setTimeout(() => { if (!started) { synth.cancel(); resolve('blocked'); } }, 900));
      };
      if (voices && voices.length) go();
      else { let done = false; const once = () => { if (done) return; done = true; go(); }; synth.addEventListener('voiceschanged', once, { once: true }); setTimeout(once, 600); }
    });
  }
  async function speak() {
    if (speaking) { stop(); return; }
    if (useAI()) {
      const my = ++aiToken;              // a newer attempt (e.g. under a real click) supersedes an older one
      aiPending = true;
      const r = await speakAI();
      if (my !== aiToken) return;
      aiPending = false;
      if (r === 'ok') return;
      if (isLoginPage) {
        updateButton(false);
        if (label) label.textContent = 'Tap to hear Mascot';
        btn.classList.add('hint');
        return;
      }
    }
    if (isLoginPage) {
      updateButton(false);
      if (label) label.textContent = 'Tap to hear Mascot';
      btn.classList.add('hint');
      return;
    }
    try {
      audio.pause();
      audio.currentTime = 0;
      await audio.play();
      speaking = true;
      lastWord = -1;
      updateButton(true);
      animateMouth();
    } catch (error) {
      // A direct button click is the most reliable way through browser autoplay restrictions.
      updateButton(false);
      if (label) label.textContent = 'Tap to hear me';
      btn.classList.add('hint');
    }
  }
  audio.addEventListener('ended', () => {
    safeStore.set(sessionStorage, 'mm-greeted', '1');
    finish();
  });
  audio.addEventListener('error', () => {
    if (label) label.textContent = 'Voice file unavailable';
    btn.classList.add('hint');
  });
  btn.addEventListener('click', speak);
  if (bot) {
    bot.setAttribute('role', 'button');
    bot.setAttribute('tabindex', '0');
    bot.setAttribute('aria-label', 'Play mascot greeting');
    bot.addEventListener('click', () => { if (!speaking) speak(); });
    bot.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (!speaking) speak(); }
    });
  }
  window.addEventListener('pagehide', () => { if (ttsOk) synth.cancel(); audio.pause(); if (rafId) cancelAnimationFrame(rafId); });

  // Automatically play on every login-page load; never auto-play on register.
  // Some browsers block audible autoplay. If that happens, the first normal page
  // interaction (anywhere on the login page, not only the mascot/button) starts it.
  if (isLoginPage) {
    const tryAutoplay = () => {
      if (speaking) return;
      speak();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(tryAutoplay, 80), { once: true });
    } else {
      setTimeout(tryAutoplay, 80);
    }
    const evs = ['mousedown', 'touchend', 'keydown'];
    const startOnFirstInteraction = (e) => {
      if (speaking || playedOnce) { evs.forEach(n => document.removeEventListener(n, startOnFirstInteraction, true)); return; }
      if (e && e.target && e.target.closest && e.target.closest('#voiceBtn, .bot')) return; // those have their own handlers
      speak();
    };
    evs.forEach(n => document.addEventListener(n, startOnFirstInteraction, true));
    window.addEventListener('pageshow', (e) => { if (e.persisted) { playedOnce = false; setTimeout(tryAutoplay, 80); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !playedOnce && !speaking) tryAutoplay(); });
  }
})();
