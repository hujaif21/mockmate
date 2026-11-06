/* MockMate AI — login mascot voice (login-voice.js)
   One-time greeting: the <audio id="mascotVoice" autoplay> in the page body plays once when the page
   loads (no loop, no button). This script only watches that audio's clock to light each word of the
   bubble at the moment it is spoken and to move the mouth with the sound.
   If the browser refuses to start sound by itself, the very first touch anywhere on the page plays
   it once — it never plays twice. */
(() => {
  'use strict';
  const audio = document.getElementById('mascotVoice');
  if (!audio) return;
  // this script runs at the very top of <body>, so the page may still be parsing → look elements up lazily
  let stage = null, mouth = null, words = [];
  function grab() {
    if (stage && words.length) return true;
    stage = document.querySelector('.ab-stage');
    if (!stage) return false;
    mouth = stage.querySelector('.b-mouth');
    words = [...stage.querySelectorAll('.bubble .w')];
    return words.length > 0;
  }

  // start time (s) of each word in the recording, and its loudness curve (20 ms steps) — for the cute-pitch voice file (audio/login-greeting-cute.*)
  const WORD_START = [0.16, 0.515, 0.71, 1.208, 1.794, 1.971, 2.486];
  const LEAD = 0.06;
  const ENV = [0,0,0,0,0,0,0,0.50,0.89,0.92,0.91,0.92,0.87,0.78,0.90,0.86,0.83,0.90,0.82,0.86,0.96,0.97,0.92,0.84,0.80,0.72,0.70,0.71,0.73,0.76,0.86,0.87,0.54,0.52,0.69,0.74,0.77,0.77,0.80,0.77,0.79,0.81,0.76,0.82,0.86,0.90,0.89,0.92,0.90,0.86,0.87,0.84,0.80,0.37,0.32,0.39,0.42,0.34,0.41,0.32,0.39,0.68,0.93,0.93,0.90,0.92,0.93,0.93,0.98,0.98,0.88,0.20,0.26,0.31,0.63,0.84,0.80,0.86,0.99,0.96,0.91,0.73,0.51,0.52,0.48,0.31,0.10,0.06,0.13,0.31,0.68,0.67,0.65,0.77,0.75,0.71,0.66,0.63,0.65,0.55,0.61,0.98,0.92,0.79,0.51,0.61,0.83,0.90,0.84,0.77,0.72,0.76,0.74,0.83,0.84,0.63,0.55,0.67,0.75,0.53,0.58,0.84,0.79,0.86,0.85,0.79,0.84,0.83,0.86,0.86,0.77,0.56,0.49,0.55,0.60,0.62,0.68,0.81,0.65,0.64,0.70,1,0.99,0.99,0.97,1.00,0.75,0.83,0.80,0.73,0.81,0.72,0.76,0.77,0.59,0.34,0.33,0.35,0.35,0.24,0.33,0.33,0.28,0.41];

  audio.loop = false;
  audio.volume = 1;
  let rafId = 0, lastWord = -1, started = false;

  function lightWord(i) {
    if (!grab() || i === lastWord) return;
    lastWord = i;
    words.forEach((w, k) => w.classList.toggle('on', k === i));
  }
  function tick() {
    if (!grab()) { rafId = requestAnimationFrame(tick); return; }
    const t = audio.currentTime;
    let idx = -1;
    WORD_START.forEach((s, k) => { if (t + LEAD >= s) idx = k; });
    lightWord(idx);
    const e = ENV[Math.min(ENV.length - 1, Math.floor(t / 0.02))] || 0;
    if (mouth) mouth.style.setProperty('--mouth-open', Math.max(0.1, Math.min(1, 0.12 + e * 1.05)).toFixed(2));
    rafId = requestAnimationFrame(tick);
  }
  function begin() {
    if (started) return;
    started = true;
    if (grab()) stage.classList.add('live');
    cancelAnimationFrame(rafId); tick();
    removeUnlock();
  }
  function end() {
    cancelAnimationFrame(rafId); rafId = 0;
    lightWord(-1);
    if (mouth) mouth.style.removeProperty('--mouth-open');
    if (stage) stage.classList.remove('live');
  }
  audio.addEventListener('playing', begin);
  if (!audio.paused && audio.currentTime > 0) begin();
  audio.addEventListener('ended', end);

  // only used if the browser blocked autoplay: first touch anywhere plays it, once
  const unlockEvents = ['mousedown', 'touchend', 'keydown'];
  function unlock() {
    if (started) { removeUnlock(); return; }
    const p = audio.play();
    if (p && p.catch) p.catch(() => {});   // still blocked? the next touch tries again
  }
  function removeUnlock() { unlockEvents.forEach(n => document.removeEventListener(n, unlock, true)); }

  // the autoplay attribute does the work; this explicit call is a safety net for browsers that ignore it
  const p = audio.play();
  if (p && p.catch) p.catch(() => unlockEvents.forEach(n => document.addEventListener(n, unlock, true)));
})();
