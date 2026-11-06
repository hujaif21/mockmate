/* ══════════════════════════════════════════════════════════════
   MockMate AI — Environment & API Configuration
   Automatically loaded into browser memory
   ══════════════════════════════════════════════════════════════ */
window.MOCKMATE_GEMINI_KEY = "";

// Automatically persist to localStorage so any page can access it immediately
try {
    if (window.MOCKMATE_GEMINI_KEY && window.MOCKMATE_GEMINI_KEY.trim()) {
        localStorage.setItem('mm_gemini_api_key', window.MOCKMATE_GEMINI_KEY.trim());
    }
} catch (_) {}

