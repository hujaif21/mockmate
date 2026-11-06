/* ══════════════════════════════════════════════════════════════
   MockMate AI — Supabase Client Setup (supabase-client.js)
   ══════════════════════════════════════════════════════════════ */
(function () {
    'use strict';

    // ─────────────────────────────────────────────────────────────
    // Supabase publishable keys (sb_publishable_) and legacy anon JWT keys are supported.
    // ─────────────────────────────────────────────────────────────
    const SUPABASE_URL = '';
    const SUPABASE_ANON_KEY = window.MOCKMATE_SUPABASE_ANON_KEY
        || '';

    const CONFIG = {
        url: SUPABASE_URL,
        anonKey: SUPABASE_ANON_KEY
    };

    function isConfigured(url, key) {
        return Boolean(
            url &&
            key &&
            key !== 'PASTE_YOUR_ANON_KEY_HERE' &&
            !url.includes('YOUR_SUPABASE_URL') &&
            !key.includes('YOUR_SUPABASE_ANON_KEY') &&
            (key.startsWith('eyJ') || key.startsWith('sb_publishable_')) &&
            url.startsWith('https://')
        );
    }

    let client = null;
    if (window.supabase && typeof window.supabase.createClient === 'function') {
        if (isConfigured(CONFIG.url, CONFIG.anonKey)) {
            client = window.supabase.createClient(CONFIG.url, CONFIG.anonKey, {
                auth: {
                    persistSession: true,
                    autoRefreshToken: true,
                    detectSessionInUrl: true,
                    storage: window.localStorage
                },
                global: {
                    headers: { 'apikey': CONFIG.anonKey }
                }
            });
            console.log('[MockMate] Supabase client created successfully for:', CONFIG.url);
        } else {
            console.error('[MockMate] Supabase is not configured. Check the project URL and publishable/anon key.');
        }
    } else {
        console.error('[MockMate] Supabase library not loaded. Check CDN script tag in HTML.');
    }

    window.mockmateSupabase = client;
    window.mockmateConfig = CONFIG;
    window.isSupabaseConfigured = () => isConfigured(CONFIG.url, CONFIG.anonKey);

    // Dynamic configuration helper (allows saving keys directly from the browser console)
    window.setMockmateSupabaseCredentials = function (url, anonKey) {
        if (!url || !anonKey) {
            console.error('Please provide both SUPABASE_URL and SUPABASE_ANON_KEY');
            return false;
        }
        localStorage.setItem('mm_supabase_url', url.trim());
        localStorage.setItem('mm_supabase_key', anonKey.trim());
        location.reload();
        return true;
    };

    // Helper: get current stored user profile
    window.getMockmateUser = function () {
        try {
            const raw = localStorage.getItem('mm-user') || sessionStorage.getItem('mm-user');
            return raw ? JSON.parse(raw) : null;
        } catch (_) {
            return null;
        }
    };

    // Helper: sign out across Supabase and local storage
    window.mockmateSignOut = async function () {
        if (client) {
            try {
                await client.auth.signOut();
            } catch (err) {
                console.warn('Supabase sign out error:', err);
            }
        }
        localStorage.removeItem('mm-user');
        sessionStorage.removeItem('mm-user');
        localStorage.removeItem('mm-remember-email');
    };
})();
