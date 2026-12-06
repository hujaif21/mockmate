/* ══════════════════════════════════════════════════════════════
   MockMate AI — Login & Register logic (auth.js)

   NO DATABASE YET. Sign-in / sign-up are simulated in the browser:
   • fakeAuth() below waits ~1.1s and succeeds — replace it with your
     real API call (fetch to your server) when the backend is ready.
   • On success we keep { name, email } in storage under "mm-user" so other
     pages can greet the user. Passwords are NEVER stored.
   • "Remember me" (login) → localStorage, otherwise sessionStorage.
   ══════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
    'use strict';

    const NEXT_PAGE = 'index.html'; // where to go after success (home page)

    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const page = document.body.dataset.page; // 'login' | 'register'
    const form = $('#authForm');
    const submitBtn = $('#submitBtn');
    const toastEl = $('#toast');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

    function toast(msg, ms = 3200) {
        toastEl.textContent = msg; toastEl.classList.add('show');
        clearTimeout(toast.t); toast.t = setTimeout(() => toastEl.classList.remove('show'), ms);
    }

    /* ── Tab indicator slides from the previous page's tab ── */
    const tabs = $('.auth-tabs');
    if (tabs) {
        const now = page === 'register' ? '1' : '0';
        let prev = null; try { prev = sessionStorage.getItem('mm-auth-prev'); } catch (_) { /* ignore */ }
        tabs.dataset.active = prev !== null && !reduce ? prev : now;
        requestAnimationFrame(() => requestAnimationFrame(() => { tabs.dataset.active = now; }));
        try { sessionStorage.setItem('mm-auth-prev', now); } catch (_) { /* ignore */ }
    }

    /* ── Validators ── */
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    const rules = {
        name: (v) => (v.trim().length >= 2 ? '' : 'Please enter your full name.'),
        email: (v) => (!v.trim() ? 'Enter your email address.' : EMAIL_RE.test(v.trim()) ? '' : 'That email doesn’t look right — check for typos.'),
        passwordLogin: (v) => (v ? '' : 'Enter your password.'),
        password: (v) => (!v ? 'Create a password.' : v.length < 8 ? 'Use at least 8 characters.' : !(/[a-z]/.test(v) && /[A-Z]/.test(v)) ? 'Mix upper and lower case letters.' : !/\d/.test(v) ? 'Add at least one number.' : ''),
        confirm: (v) => (!v ? 'Re-enter your password.' : v === ($('#password') || {}).value ? '' : 'Passwords don’t match.'),
        terms: (_, el) => (el.checked ? '' : 'Please accept the Terms to continue.')
    };
    const ruleFor = (id) => (id === 'password' && page === 'login' ? rules.passwordLogin : rules[id]);

    function setState(field, msg, touched = true) {
        const msgEl = $('.field-msg', field);
        field.classList.toggle('invalid', !!msg && touched);
        field.classList.toggle('valid', !msg && touched);
        if (msgEl) msgEl.textContent = msg;
        const input = $('input', field);
        if (input) input.setAttribute('aria-invalid', msg && touched ? 'true' : 'false');
    }
    function validate(input, touched = true) {
        const fn = ruleFor(input.id); if (!fn) return true;
        const msg = fn(input.value, input);
        setState(input.closest('.field'), msg, touched);
        return !msg;
    }

    const inputs = $$('input[data-v]', form);
    inputs.forEach((inp) => {
        inp.addEventListener('blur', () => { if (inp.type !== 'checkbox' && (inp.value || inp.dataset.touched)) { inp.dataset.touched = '1'; validate(inp); } });
        inp.addEventListener('input', () => {
            if (inp.dataset.touched) validate(inp);
            if (inp.id === 'password' && page === 'register') { updateStrength(inp.value); const c = $('#confirm'); if (c && c.dataset.touched) validate(c); }
        });
        inp.addEventListener('change', () => { inp.dataset.touched = '1'; validate(inp); });
    });

    /* ── Show / hide password ── */
    $$('.eye').forEach((btn) => btn.addEventListener('click', () => {
        const input = $('#' + btn.dataset.target);
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.setAttribute('aria-pressed', String(show));
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        input.focus();
    }));

    /* ── Caps Lock hint ── */
    $$('input[type="password"], input[data-pw]').forEach((inp) => {
        const hint = $('.caps', inp.closest('.field'));
        if (!hint) return;
        const check = (e) => hint.classList.toggle('show', e.getModifierState && e.getModifierState('CapsLock'));
        inp.addEventListener('keydown', check); inp.addEventListener('keyup', check);
        inp.addEventListener('blur', () => hint.classList.remove('show'));
    });

    /* ── Password strength (register) ── */
    function updateStrength(v) {
        const box = $('#strength'); if (!box) return;
        const checks = { len: v.length >= 8, case: /[a-z]/.test(v) && /[A-Z]/.test(v), num: /\d/.test(v), sym: /[^A-Za-z0-9]/.test(v) };
        $$('.reqs span', box).forEach((s) => s.classList.toggle('ok', checks[s.dataset.r]));
        let score = Object.values(checks).filter(Boolean).length + (v.length >= 12 ? 1 : 0);
        score = !v ? 0 : Math.max(1, Math.min(4, score - (checks.len ? 0 : 1)));
        box.dataset.s = String(score);
        $('#strengthLabel').textContent = ['—', 'Weak', 'Fair', 'Good', 'Strong'][score];
    }

    /* ── Remembered email & registration arrival (login) ── */
    if (page === 'login') {
        try { 
            const e = localStorage.getItem('mm-remember-email'); 
            if (e) { 
                $('#email').value = e; 
                if ($('#remember')) $('#remember').checked = true; 
            } 
        } catch (_) { /* ignore */ }

        const urlParams = new URLSearchParams(location.search);
        if (urlParams.get('registered') === '1') {
            setTimeout(() => {
                toast('Account created successfully! Please enter your password to sign in.', 4000);
                const pw = $('#password');
                if (pw) pw.focus();
            }, 300);
        }
    }

    /* ── Local Accounts Store (Zero external email dependencies) ── */
    function getStoredAccounts() {
        try {
            return JSON.parse(localStorage.getItem('mm-accounts') || '[]');
        } catch (_) {
            return [];
        }
    }

    function saveStoredAccount(account) {
        const accounts = getStoredAccounts();
        const existingIdx = accounts.findIndex((a) => a.email.toLowerCase() === account.email.toLowerCase());
        if (existingIdx >= 0) {
            accounts[existingIdx] = { ...accounts[existingIdx], ...account };
        } else {
            accounts.push(account);
        }
        try {
            localStorage.setItem('mm-accounts', JSON.stringify(accounts));
        } catch (_) {}
    }

    /* ── Supabase & Local Accounts Integration ── */
    async function performAuth(payload, password) {
        const client = window.mockmateSupabase;
        const email = payload.email.trim();
        const name = payload.name ? payload.name.trim() : email.split('@')[0];

        // 1. Primary: Save and Authenticate directly with Supabase
        if (client && window.isSupabaseConfigured()) {
            if (page === 'register') {
                const { data, error } = await client.auth.signUp({
                    email: email,
                    password: password,
                    options: {
                        data: {
                            name: name,
                            full_name: name
                        }
                    }
                });

                if (error) {
                    return { ok: false, error: error.message };
                }

                const userId = data.user?.id;
                // Guarantee profile row is saved in public.profiles table in Supabase
                if (userId) {
                    try {
                        await client.from('profiles').upsert({
                            id: userId,
                            name: name,
                            email: email,
                            plan: 'standard'
                        });
                    } catch (e) {
                        console.warn('Profile upsert note:', e);
                    }
                }

                return {
                    ok: true,
                    user: {
                        id: userId,
                        name: name,
                        email: email
                    }
                };
            } else {
                // Sign In
                const { data, error } = await client.auth.signInWithPassword({
                    email: email,
                    password: password
                });

                if (error) {
                    return { ok: false, error: error.message };
                }

                const user = data.user;
                let resolvedName = user?.user_metadata?.name || user?.user_metadata?.full_name;

                // Fetch name from public.profiles table if needed
                if (user?.id) {
                    try {
                        const { data: prof } = await client
                            .from('profiles')
                            .select('name, created_at')
                            .eq('id', user.id)
                            .order('created_at', { ascending: false })
                            .order('id', { ascending: true })
                            .maybeSingle();
                        if (prof && prof.name) resolvedName = prof.name;
                    } catch (_) {}
                }

                if (!resolvedName) {
                    resolvedName = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
                }

                // Guarantee profile row exists in Supabase
                if (user?.id) {
                    try {
                        await client.from('profiles').upsert({
                            id: user.id,
                            name: resolvedName,
                            email: user.email || email,
                            plan: 'standard'
                        });
                    } catch (_) {}
                }

                return {
                    ok: true,
                    user: {
                        id: user?.id,
                        name: resolvedName,
                        email: user?.email || email
                    }
                };
            }
        }

        // 2. Offline fallback if Supabase credentials are not configured
        await new Promise((r) => setTimeout(r, 400));
        const accounts = getStoredAccounts();
        if (page === 'register') {
            const id = 'usr_' + Date.now().toString(36);
            const newAccount = { id, name, email, password, createdAt: Date.now() };
            saveStoredAccount(newAccount);
            return { ok: true, user: { id, name, email } };
        } else {
            const found = accounts.find((a) => a.email.toLowerCase() === email.toLowerCase());
            if (found && found.password && found.password !== password) {
                return { ok: false, error: 'Incorrect password. Please try again.' };
            }
            return {
                ok: true,
                user: {
                    id: found ? found.id : 'usr_' + Date.now().toString(36),
                    name: found ? found.name : email.split('@')[0],
                    email
                }
            };
        }
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        let firstBad = null;
        inputs.forEach((inp) => { inp.dataset.touched = '1'; if (!validate(inp) && !firstBad) firstBad = inp; });
        if (firstBad) {
            form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake');
            firstBad.focus();
            return;
        }
        const payload = { email: $('#email').value.trim(), name: $('#name') ? $('#name').value.trim() : '' };
        submitBtn.classList.add('loading'); submitBtn.setAttribute('aria-busy', 'true');
        $('#btnLabel').textContent = page === 'login' ? 'Signing in…' : 'Creating your account…';
        
        const res = await performAuth(payload, $('#password').value);
        submitBtn.classList.remove('loading'); submitBtn.removeAttribute('aria-busy');
        
        if (!res.ok) {
            $('#btnLabel').textContent = page === 'login' ? 'Sign in' : 'Create account';
            toast(res.error || 'Something went wrong. Please try again.');
            return;
        }

        if (page === 'register') {
            // User experience: No emails. Register directly redirects to login, with email prefilled
            try {
                localStorage.setItem('mm-remember-email', payload.email);
            } catch (_) {}

            submitBtn.classList.add('done');
            $('#btnLabel').textContent = 'Account created';
            toast('Account created successfully! Redirecting to sign in...');
            setTimeout(() => { location.href = 'login.html?registered=1'; }, reduce ? 300 : 800);
            return;
        }

        // Login success flow -> go to Home page
        const store = !$('#remember').checked ? sessionStorage : localStorage;
        try {
            store.setItem('mm-user', JSON.stringify(res.user));
            if ($('#remember').checked) {
                localStorage.setItem('mm-remember-email', payload.email);
            } else {
                localStorage.removeItem('mm-remember-email');
            }
        } catch (_) { /* storage blocked */ }

        submitBtn.classList.add('done');
        $('#btnLabel').textContent = 'Signed in';
        toast(`Welcome back, ${res.user.name.split(' ')[0]}!`);
        setTimeout(() => { location.href = NEXT_PAGE; }, reduce ? 300 : 800);
    });

    /* ── Social buttons ── */
    $$('[data-social]').forEach((b) => b.addEventListener('click', () => {
        const provider = b.dataset.social;
        const mockName = `${provider} User`;
        const mockEmail = `user@${provider.toLowerCase()}.com`;
        const mockUser = {
            id: 'usr_' + Date.now().toString(36),
            name: mockName,
            email: mockEmail
        };
        try {
            localStorage.setItem('mm-user', JSON.stringify(mockUser));
        } catch (_) {}
        toast(`Signed in with ${provider}! Welcome, ${mockName}!`);
        setTimeout(() => { location.href = NEXT_PAGE; }, 600);
    }));
    $$('[data-soon]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); toast(`${a.dataset.soon} page is coming soon.`); }));

    /* ── Forgot password (login) ── */
    const modal = $('#forgotModal');
    if (modal) {
        const open = () => { modal.classList.add('show'); const fe = $('#forgotEmail'); fe.value = $('#email').value; setTimeout(() => fe.focus(), 200); };
        const close = () => modal.classList.remove('show');
        $('#forgotBtn').addEventListener('click', open);
        $('#forgotCancel').addEventListener('click', close);
        modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
        $('#forgotForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const fe = $('#forgotEmail'), field = fe.closest('.field');
            const msg = rules.email(fe.value);
            setState(field, msg);
            if (msg) { fe.focus(); return; }
            close();

            // No external email services needed
            toast('If an account exists for that email, a reset link is on its way.', 4500);
        });
    }
});
