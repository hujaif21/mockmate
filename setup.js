/* ══════════════════════════════════════════════════════════════
   MockMate AI — Setup Screen Logic
   Role/level selects · interview type · resume upload ·
   interviewer style · session length · focus areas ·
   job description · live validation · launch transition
   + premium FX: cursor spotlight, background parallax, ready pop
   All features are free — no plan restrictions.
   ══════════════════════════════════════════════════════════════ */
(() => {
    'use strict';

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let isLaunching = false;
    let wasValid = false;

    const state = {
        role: null,
        level: null,
        type: null,
        resumeFile: null,
        resumeFileObj: null,
        resumeUrl: null,
        persona: null,
        sessionLength: 30,
        focusAreas: [],
        jobDescription: null
    };

    document.addEventListener('DOMContentLoaded', () => {
        initSetupReveal();
        initPremiumFX();
        initCustomSelect('roleTrigger', 'rolePanel', 'roleTriggerText', onRoleChange);
        initCustomSelect('levelTrigger', 'levelPanel', 'levelTriggerText', onLevelChange);
        initTypeCards();
        initPersonaCards();
        initDropzone();
        initSessionLength();
        initFocusChips();
        initJobDescription();
        initStartButton();
        updateSummary();
    });

    // ── Entrance reveal ──
    // Elements are visible by default (no animate-on-scroll class).
    // A subtle opacity fade is used as the only entrance animation.
    function initSetupReveal() {
        const header = document.querySelector('.setup-header');
        const sections = document.querySelectorAll('.setup-section');
        const summary = document.getElementById('setupSummary');

        const els = [header, ...sections, summary].filter(Boolean);

        if (typeof gsap === 'undefined' || prefersReducedMotion) {
            els.forEach(el => { if (el) el.style.opacity = '1'; });
            return;
        }

        // clearProps hands `transform` back to CSS afterwards, so the card hover-lift keeps working
        const tl = gsap.timeline({ defaults: { ease: 'power3.out', clearProps: 'transform' } });
        if (header) tl.fromTo(header, { opacity: 0, y: 15 }, { opacity: 1, y: 0, duration: 0.6 });
        if (sections.length) tl.fromTo(sections,
            { opacity: 0, y: 20 },
            { opacity: 1, y: 0, duration: 0.6, stagger: 0.1 },
            '-=0.4'
        );
        if (summary) tl.fromTo(summary,
            { opacity: 0, x: 20 },
            { opacity: 1, x: 0, duration: 0.6 },
            '-=0.4'
        );
    }

    // ── Premium FX: cursor spotlight on cards + gentle background parallax ──
    function initPremiumFX() {
        const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
        if (prefersReducedMotion || !finePointer) return;

        const cards = document.querySelectorAll('.setup-section, .setup-summary');
        cards.forEach(card => {
            card.addEventListener('pointermove', (e) => {
                const r = card.getBoundingClientRect();
                card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
                card.style.setProperty('--my', (e.clientY - r.top) + 'px');
            });
        });

        const bg = document.querySelector('.premium-bg');
        if (!bg) return;
        let raf = null, px = 0, py = 0;
        window.addEventListener('pointermove', (e) => {
            px = (e.clientX / window.innerWidth - 0.5) * 2;
            py = (e.clientY / window.innerHeight - 0.5) * 2;
            if (raf) return;
            raf = requestAnimationFrame(() => {
                bg.style.setProperty('--px', px.toFixed(3));
                bg.style.setProperty('--py', py.toFixed(3));
                raf = null;
            });
        }, { passive: true });
    }

    // ── Generic accessible custom dropdown ──
    function initCustomSelect(triggerId, panelId, textId, onChange) {
        const trigger = document.getElementById(triggerId);
        const panel = document.getElementById(panelId);
        const textEl = document.getElementById(textId);
        if (!trigger || !panel) return;

        const wrap = trigger.closest('.select-wrap');
        const options = Array.from(panel.querySelectorAll('.select-option'));
        let activeIndex = -1;

        function closeAllSelects() {
            document.querySelectorAll('.select-panel.open').forEach(p => p.classList.remove('open'));
            document.querySelectorAll('.select-trigger.open').forEach(t => {
                t.classList.remove('open');
                t.setAttribute('aria-expanded', 'false');
            });
            document.querySelectorAll('.select-wrap.open').forEach(w => w.classList.remove('open'));
            document.querySelectorAll('.setup-section.has-open-dropdown').forEach(s => s.classList.remove('has-open-dropdown'));
            activeIndex = -1;
            options.forEach(o => o.classList.remove('option-active'));
        }

        function openPanel() {
            closeAllSelects();
            panel.classList.add('open');
            trigger.classList.add('open');
            trigger.setAttribute('aria-expanded', 'true');
            if (wrap) wrap.classList.add('open');
            const section = trigger.closest('.setup-section');
            if (section) section.classList.add('has-open-dropdown');
            // Focus the selected option or first
            const selIdx = options.findIndex(o => o.classList.contains('selected'));
            activeIndex = selIdx >= 0 ? selIdx : 0;
            highlightOption();
        }

        function closePanel() {
            closeAllSelects();
            trigger.focus();
        }

        function selectOption(opt) {
            options.forEach(o => {
                o.classList.remove('selected');
                o.setAttribute('aria-selected', 'false');
            });
            opt.classList.add('selected');
            opt.setAttribute('aria-selected', 'true');
            textEl.textContent = opt.textContent;
            trigger.classList.add('filled');
            closeAllSelects();
            trigger.focus();
            onChange(opt.dataset.value);
        }

        function highlightOption() {
            options.forEach(o => o.classList.remove('option-active'));
            if (activeIndex >= 0 && activeIndex < options.length) {
                options[activeIndex].classList.add('option-active');
                options[activeIndex].scrollIntoView({ block: 'nearest' });
            }
        }

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            if (panel.classList.contains('open')) {
                closePanel();
            } else {
                openPanel();
            }
        });

        // Keyboard navigation: arrow keys open/navigate, Enter/Space select, Esc closes
        trigger.addEventListener('keydown', (e) => {
            const isOpen = panel.classList.contains('open');

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (!isOpen) {
                    openPanel();
                } else {
                    activeIndex = Math.min(activeIndex + 1, options.length - 1);
                    highlightOption();
                }
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (!isOpen) {
                    openPanel();
                } else {
                    activeIndex = Math.max(activeIndex - 1, 0);
                    highlightOption();
                }
            } else if (e.key === 'Enter' || e.key === ' ') {
                if (isOpen && activeIndex >= 0) {
                    e.preventDefault();
                    selectOption(options[activeIndex]);
                }
            } else if (e.key === 'Escape') {
                if (isOpen) {
                    e.preventDefault();
                    closePanel();
                }
            }
        });

        options.forEach(opt => {
            opt.addEventListener('click', (e) => {
                e.stopPropagation();
                selectOption(opt);
            });
        });

        document.addEventListener('click', closeAllSelects);
    }

    function onRoleChange(value) {
        const otherInput = document.getElementById('roleOtherInput');
        if (value === 'Other') {
            otherInput.classList.add('show');
            otherInput.focus();
            state.role = otherInput.value.trim() || null;
            otherInput.oninput = () => {
                state.role = otherInput.value.trim() || null;
                updateSummary();
                validateForm();
            };
        } else {
            otherInput.classList.remove('show');
            state.role = value;
        }
        updateSummary();
        validateForm();
    }

    function onLevelChange(value) {
        state.level = value;
        updateSummary();
        validateForm();
    }

    // ── Interview type — required single-select ──
    function initTypeCards() {
        const cards = document.querySelectorAll('#typeCards .type-card');
        cards.forEach(card => {
            card.addEventListener('click', () => {
                cards.forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                state.type = card.dataset.value;
                updateSummary();
                validateForm();
            });
        });
    }

    // ── Interviewer style — optional single-select radio group ──
    function initPersonaCards() {
        const grid = document.getElementById('personaGrid');
        if (!grid) return;
        const cards = Array.from(grid.querySelectorAll('.persona-card'));

        cards.forEach(card => {
            card.addEventListener('click', () => {
                cards.forEach(c => {
                    c.classList.remove('selected');
                    c.setAttribute('aria-checked', 'false');
                    c.setAttribute('tabindex', '-1');
                });
                card.classList.add('selected');
                card.setAttribute('aria-checked', 'true');
                card.setAttribute('tabindex', '0');
                state.persona = card.dataset.value;
                updateSummary();
            });
        });

        // Arrow key navigation for radio group
        grid.addEventListener('keydown', (e) => {
            if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
            e.preventDefault();
            const currentIdx = cards.findIndex(c => c === document.activeElement);
            let nextIdx;
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                nextIdx = (currentIdx + 1) % cards.length;
            } else {
                nextIdx = (currentIdx - 1 + cards.length) % cards.length;
            }
            cards[nextIdx].focus();
            cards[nextIdx].click();
        });
    }

    // ── Session length — segmented control ──
    function initSessionLength() {
        const control = document.getElementById('lengthControl');
        if (!control) return;
        const segments = control.querySelectorAll('.seg-btn');

        segments.forEach(seg => {
            seg.addEventListener('click', () => {
                segments.forEach(s => {
                    s.classList.remove('selected');
                    s.setAttribute('aria-checked', 'false');
                });
                seg.classList.add('selected');
                seg.setAttribute('aria-checked', 'true');
                state.sessionLength = parseInt(seg.dataset.value, 10);
                updateSummary();
            });
        });
    }

    // ── Focus area chips — optional multi-select ──
    function initFocusChips() {
        const container = document.getElementById('focusChips');
        if (!container) return;
        const chips = container.querySelectorAll('.chip');

        chips.forEach(chip => {
            chip.addEventListener('click', () => {
                chip.classList.toggle('selected');
                const val = chip.dataset.value;
                if (chip.classList.contains('selected')) {
                    if (!state.focusAreas.includes(val)) state.focusAreas.push(val);
                } else {
                    state.focusAreas = state.focusAreas.filter(v => v !== val);
                }
                updateSummary();
            });
        });
    }

    // ── Job description — collapsible textarea ──
    function initJobDescription() {
        const toggle = document.getElementById('jdToggle');
        const panel = document.getElementById('jdPanel');
        const textarea = document.getElementById('jdInput');
        const counter = document.getElementById('jdCount');
        if (!toggle || !panel || !textarea) return;

        toggle.addEventListener('click', () => {
            const isExpanded = toggle.getAttribute('aria-expanded') === 'true';
            toggle.setAttribute('aria-expanded', String(!isExpanded));
            panel.hidden = isExpanded;
            if (!isExpanded) textarea.focus();
        });

        textarea.addEventListener('input', () => {
            if (counter) counter.textContent = textarea.value.length;
            state.jobDescription = textarea.value.trim() || null;
            updateSummary();
        });
    }

    // ── Resume dropzone — drag/drop + click, PDF only, simulated parse ──
    function initDropzone() {
        const zone = document.getElementById('dropzone');
        const input = document.getElementById('resumeFileInput');
        const errorEl = document.getElementById('dropzoneError');
        const successEl = document.getElementById('dropzoneSuccess');
        const nameEl = document.getElementById('resumeFileName');
        const removeBtn = document.getElementById('resumeRemoveBtn');
        if (!zone) return;

        zone.addEventListener('click', () => input.click());

        ['dragenter', 'dragover'].forEach(evt => {
            zone.addEventListener(evt, (e) => { e.preventDefault(); zone.classList.add('dragover'); });
        });
        ['dragleave', 'drop'].forEach(evt => {
            zone.addEventListener(evt, (e) => { e.preventDefault(); zone.classList.remove('dragover'); });
        });
        zone.addEventListener('drop', (e) => {
            if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
        });
        input.addEventListener('change', () => {
            if (input.files.length) handleFile(input.files[0]);
        });

        async function handleFile(file) {
            errorEl.classList.remove('show');
            const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
            const under5mb = file.size <= 5 * 1024 * 1024;

            if (!isPdf || !under5mb) {
                errorEl.classList.add('show');
                return;
            }

            zone.classList.add('parsing');
            zone.querySelector('.dropzone-title').textContent = 'Uploading and processing resume...';
            state.resumeFile = file.name;
            state.resumeFileObj = file;

            // Optional Supabase Storage upload to 'resumes' bucket
            let resumePath = null;
            const client = window.mockmateSupabase;
            if (client && typeof window.isSupabaseConfigured === 'function' && window.isSupabaseConfigured()) {
                try {
                    let userId = null;
                    const { data: { session } } = await client.auth.getSession();
                    if (session && session.user) {
                        userId = session.user.id;
                    } else {
                        const stored = JSON.parse(localStorage.getItem('mm-user') || sessionStorage.getItem('mm-user') || 'null');
                        userId = stored?.id;
                    }

                    if (userId) {
                        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
                        const filePath = `${userId}/${Date.now()}_${cleanName}`;
                        const { data: uploadData, error: uploadErr } = await client.storage
                            .from('resumes')
                            .upload(filePath, file, { cacheControl: '3600', upsert: true });

                        if (!uploadErr && uploadData) {
                            resumePath = uploadData.path || filePath;
                            state.resumeUrl = resumePath;
                        }
                    }
                } catch (e) {
                    console.warn('Supabase resume upload note:', e);
                }
            }

            setTimeout(() => {
                zone.classList.remove('parsing');
                zone.style.display = 'none';
                successEl.classList.add('show');
                nameEl.textContent = file.name;
                updateSummary();
            }, 800);
        }

        removeBtn.addEventListener('click', () => {
            successEl.classList.remove('show');
            zone.style.display = '';
            zone.querySelector('.dropzone-title').textContent = 'Drop your resume here, or click to browse';
            input.value = '';
            state.resumeFile = null;
            state.resumeFileObj = null;
            state.resumeUrl = null;
            updateSummary();
        });
    }

    // ── Live summary + progress + validation ──
    function updateSummary() {
        setSummary('summaryRole', state.role);
        setSummary('summaryLevel', state.level);
        setSummary('summaryType', state.type);
        setSummary('summaryLength', state.sessionLength + ' min');
        setSummary('summaryFocus', state.focusAreas.length ? state.focusAreas.join(', ') : null, 'Not set');
        setSummary('summaryResume', state.resumeFile, 'Not linked');
        setSummary('summaryPersona', state.persona, 'Default');

        // Section number completion indicators
        updateSectionNum('sectionNum1', !!(state.role && state.level));
        updateSectionNum('sectionNum2', !!state.type);
        // Optional sections light up once the user actually customises something
        updateSectionNum('sectionNum3', state.sessionLength !== 30 || state.focusAreas.length > 0);
        updateSectionNum('sectionNum4', !!(state.persona || state.resumeFile || state.jobDescription));

        // Progress bar
        const done = [state.role, state.level, state.type].filter(Boolean).length;
        const progressText = document.getElementById('progressText');
        const progressBar = document.getElementById('progressFill');
        if (progressText) progressText.textContent = done + ' of 3 required';
        if (progressBar) progressBar.style.width = Math.round((done / 3) * 100) + '%';
        
        // Checklist updates
        toggleChecklist('checkRole', !!state.role);
        toggleChecklist('checkLevel', !!state.level);
        toggleChecklist('checkType', !!state.type);
    }
    
    function toggleChecklist(id, done) {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('done', done);
    }

    function setSummary(id, value, emptyLabel) {
        const el = document.getElementById(id);
        if (!el) return;
        if (value) {
            el.textContent = value;
            el.classList.remove('pending');
        } else {
            el.textContent = emptyLabel || 'Not set';
            el.classList.add('pending');
        }
    }

    // Toggles .is-complete on the parent section — setup.css draws the green check from it.
    // (The .num-text / .num-check markup is left untouched.)
    function updateSectionNum(id, done) {
        const el = document.getElementById(id);
        if (!el) return;
        const section = el.closest('.setup-section');
        if (section) section.classList.toggle('is-complete', done);
    }

    function validateForm() {
        const btn = document.getElementById('startInterviewBtn');
        const hint = document.getElementById('startHint');
        const isValid = !!(state.role && state.level && state.type);
        btn.disabled = !isValid;
        if (hint) {
            hint.textContent = isValid
                ? 'All set — ready to start.'
                : 'Complete the 3 required fields to start.';
            hint.classList.toggle('ready', isValid);
        }
        // One-time pop the moment the form becomes valid
        if (isValid && !wasValid && !prefersReducedMotion) {
            btn.classList.remove('just-ready');
            void btn.offsetWidth; // restart the animation
            btn.classList.add('just-ready');
            setTimeout(() => btn.classList.remove('just-ready'), 900);
        }
        wasValid = isValid;
    }

    // ── Start Interview → launch transition → Interview Interface ──
    function initStartButton() {
        const btn = document.getElementById('startInterviewBtn');
        if (!btn) return;
        btn.addEventListener('click', () => {
            if (btn.disabled || isLaunching) return;
            runLaunchSequence();
        });

        // Coming back with the browser Back button: reset the overlay instead of leaving it stuck
        window.addEventListener('pageshow', (e) => {
            if (!e.persisted) return;
            isLaunching = false;
            const overlay = document.getElementById('launchOverlay');
            const bar = document.getElementById('launchBarFill');
            if (overlay) overlay.classList.remove('show');
            if (bar) { bar.style.transition = 'none'; bar.style.width = '0%'; }
        });
    }

    async function saveInitialSessionToSupabase(sessionId) {
        const client = window.mockmateSupabase;
        if (!client || typeof window.isSupabaseConfigured !== 'function' || !window.isSupabaseConfigured()) {
            return { saved: false, error: 'Supabase client is not configured or did not load.' };
        }
        try {
            const { data: { session }, error: authError } = await client.auth.getSession();
            if (authError) throw authError;
            if (!session?.user?.id) {
                return { saved: false, error: 'Please sign in with your MockMate account before starting an interview.' };
            }

            const sessionRecord = {
                id: sessionId,
                role: state.role || 'Software Engineer',
                level: state.level || 'Mid-level (3–5 yrs)',
                type: state.type || 'Technical',
                persona: state.persona || 'Supportive',
                session_length: parseInt(state.sessionLength, 10) || 30,
                focus_areas: state.focusAreas || [],
                job_description: state.jobDescription || null,
                resume_url: state.resumeUrl || (state.resumeFile || null),
                voice: false,
                duration_sec: 0,
                total: 8,
                created_at: new Date().toISOString()
            };

            sessionRecord.user_id = session.user.id;

            const { error } = await client.from('interview_sessions').insert(sessionRecord);
            if (error) {
                console.error('Supabase interview_sessions insert error:', error.message || error);
                return { saved: false, error: error.message || 'Supabase rejected the session row.' };
            }
            console.log('Session record saved to Supabase:', sessionId);
            return { saved: true };
        } catch (err) {
            console.error('Supabase session save error:', err);
            return { saved: false, error: err.message || 'Unexpected error while saving the session.' };
        }
    }

    function runLaunchSequence() {
        isLaunching = true;
        const overlay = document.getElementById('launchOverlay');
        const msg = document.getElementById('launchMsg');
        const bar = document.getElementById('launchBarFill');
        const TOTAL = 2400;
        const messages = [
            'Setting up your session...',
            'Briefing your ' + (state.persona || 'AI') + ' interviewer...',
            'Generating your first question...'
        ];
        overlay.classList.add('show');

        // Generate unique session ID matching schema (e.g. s + timestamp + random)
        const sessionId = 's' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
        const savePromise = saveInitialSessionToSupabase(sessionId);

        // Progress bar fills over the whole launch time
        if (bar) {
            bar.style.transition = 'none';
            bar.style.width = '0%';
            void bar.offsetWidth;
            bar.style.transition = 'width ' + TOTAL + 'ms cubic-bezier(0.4, 0, 0.2, 1)';
            bar.style.width = '100%';
        }

        let i = 0;
        msg.textContent = messages[0];
        const interval = setInterval(() => {
            i++;
            if (i < messages.length) {
                msg.style.opacity = 0;
                setTimeout(() => { msg.textContent = messages[i]; msg.style.opacity = 1; }, 220);
            }
        }, 750);

        setTimeout(async () => {
            clearInterval(interval);
            // Ensure Supabase save finishes before navigation
            let saveResult;
            try { saveResult = await savePromise; } catch (err) {
                saveResult = { saved: false, error: err.message };
            }
            if (!saveResult?.saved) {
                isLaunching = false;
                overlay.classList.remove('show');
                const hint = document.getElementById('startHint');
                if (hint) {
                    hint.textContent = 'Could not save session: ' + (saveResult?.error || 'Unknown Supabase error.');
                    hint.classList.add('error');
                }
                return;
            }

            const params = new URLSearchParams({
                session_id: sessionId,
                role: state.role || '',
                level: state.level || '',
                type: state.type || '',
                length: String(state.sessionLength)
            });
            // Optional extras are only sent when the user actually set them
            if (state.persona) params.set('persona', state.persona);
            if (state.focusAreas.length) params.set('focus', state.focusAreas.join(','));
            if (state.resumeUrl || state.resumeFile) params.set('resume', state.resumeUrl || state.resumeFile);
            if (state.jobDescription) {
                try { sessionStorage.setItem('mm-job-description', state.jobDescription); } catch (_) {}
            }
            window.location.href = 'interview.html?' + params.toString();
        }, TOTAL);
    }

})();
