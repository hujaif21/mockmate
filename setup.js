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
        resumeText: null,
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
        initOfflineToggle();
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

    // ── Offline Mode Toggle (FastAPI + Ollama Fallback) ──
    function initOfflineToggle() {
        const topbarToggle = document.getElementById('topbarOfflineToggle');
        const topbarLabel = document.getElementById('topbarOfflineLabel');
        const setupSwitch = document.getElementById('setupOfflineToggle');
        const setupCard = document.getElementById('setupOfflineCard');
        const setupBadge = document.getElementById('setupOfflineBadge');
        const summaryMode = document.getElementById('summaryMode');

        function setOfflineState(isOff) {
            localStorage.setItem('mm_offline_mode', isOff ? 'true' : 'false');
            
            if (setupSwitch) setupSwitch.checked = isOff;
            if (setupCard) setupCard.classList.toggle('is-offline', isOff);
            if (setupBadge) {
                setupBadge.textContent = isOff ? 'Local Active' : 'Cloud Active';
            }
            if (topbarToggle) {
                topbarToggle.classList.toggle('is-offline', isOff);
                topbarToggle.setAttribute('aria-checked', isOff ? 'true' : 'false');
                topbarToggle.title = isOff 
                    ? 'Active: Local Offline Mode (Click to switch to Cloud Mode)' 
                    : 'Active: Cloud Mode (Click to switch to Local Offline Mode)';
            }
            if (topbarLabel) {
                topbarLabel.textContent = isOff ? 'Local Offline Mode' : 'Cloud Mode';
            }
            if (summaryMode) {
                summaryMode.textContent = isOff ? 'Local Offline Mode' : 'Cloud Mode';
                summaryMode.classList.remove('pending');
            }

            // Sync with FastAPI backend in background
            try {
                fetch('/api/toggle-offline', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Offline-Mode': isOff ? 'true' : 'false'
                    },
                    body: JSON.stringify({ offline: isOff })
                }).catch(() => {});
            } catch (_) {}
        }

        // Initialize from localStorage (default OFF)
        const isOffline = localStorage.getItem('mm_offline_mode') === 'true';
        setOfflineState(isOffline);

        if (setupSwitch) {
            setupSwitch.addEventListener('change', () => {
                setOfflineState(setupSwitch.checked);
            });
        }
        if (topbarToggle) {
            topbarToggle.addEventListener('click', () => {
                const current = localStorage.getItem('mm_offline_mode') === 'true';
                setOfflineState(!current);
            });
        }
    }

    // ── Job description — collapsible textarea + skill detector ──
    const JD_KEYWORDS = [
        'Python', 'JavaScript', 'TypeScript', 'Java', 'C++', 'Go', 'Rust',
        'React', 'Node.js', 'Next.js', 'Vue', 'Angular', 'Django', 'FastAPI', 'Spring Boot',
        'AWS', 'GCP', 'Azure', 'Docker', 'Kubernetes', 'Terraform', 'CI/CD', 'Kafka',
        'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'GraphQL', 'REST', 'gRPC',
        'Microservices', 'Distributed Systems', 'System Design'
    ];

    function initJobDescription() {
        const toggle = document.getElementById('jdToggle');
        const panel = document.getElementById('jdPanel');
        const textarea = document.getElementById('jdInput');
        const counter = document.getElementById('jdCount');
        const skillsEl = document.getElementById('jdDetectedSkills');
        if (!toggle || !panel || !textarea) return;

        toggle.addEventListener('click', () => {
            const isExpanded = toggle.getAttribute('aria-expanded') === 'true';
            toggle.setAttribute('aria-expanded', String(!isExpanded));
            panel.hidden = isExpanded;
            if (!isExpanded) textarea.focus();
        });

        textarea.addEventListener('input', () => {
            const val = textarea.value;
            if (counter) counter.textContent = `${val.length} / 4000`;
            state.jobDescription = val.trim() || null;

            // Detect matching tech skills
            if (skillsEl) {
                if (val.trim().length > 20) {
                    const matched = JD_KEYWORDS.filter(k => new RegExp(`\\b${k.replace(/[.+]/g, '\\$&')}\\b`, 'i').test(val));
                    if (matched.length) {
                        skillsEl.style.display = 'flex';
                        skillsEl.innerHTML = '<span style="font-size:0.7rem;font-weight:700;color:#0A7A60;margin-right:4px;">Detected skills:</span>' +
                            matched.map(s => `<span class="chip chip-easy" style="font-size:0.65rem;padding:1px 6px;">${s}</span>`).join('');
                    } else {
                        skillsEl.style.display = 'none';
                        skillsEl.innerHTML = '';
                    }
                } else {
                    skillsEl.style.display = 'none';
                    skillsEl.innerHTML = '';
                }
            }
            updateSummary();
        });
    }

    // ── Resume dropzone + text paste mode ──
    function initDropzone() {
        const zone = document.getElementById('dropzone');
        const input = document.getElementById('resumeFileInput');
        const errorEl = document.getElementById('dropzoneError');
        const successEl = document.getElementById('dropzoneSuccess');
        const nameEl = document.getElementById('resumeFileName');
        const subEl = document.getElementById('resumeFileSub');
        const removeBtn = document.getElementById('resumeRemoveBtn');

        const btnUpload = document.getElementById('btnResumeUpload');
        const btnPaste = document.getElementById('btnResumePaste');
        const uploadSection = document.getElementById('resumeUploadSection');
        const pasteSection = document.getElementById('resumePasteSection');
        const textInput = document.getElementById('resumeTextInput');
        const textCounter = document.getElementById('resumeTextCount');

        // Mode tabs (Upload vs Paste)
        if (btnUpload && btnPaste) {
            btnUpload.addEventListener('click', () => {
                btnUpload.classList.add('active');
                btnPaste.classList.remove('active');
                btnUpload.style.background = '#fff';
                btnUpload.style.color = 'var(--iv-green-d, #0A7A60)';
                btnPaste.style.background = 'transparent';
                btnPaste.style.color = '#64748B';
                if (uploadSection) uploadSection.style.display = 'block';
                if (pasteSection) pasteSection.style.display = 'none';
            });

            btnPaste.addEventListener('click', () => {
                btnPaste.classList.add('active');
                btnUpload.classList.remove('active');
                btnPaste.style.background = '#fff';
                btnPaste.style.color = 'var(--iv-green-d, #0A7A60)';
                btnUpload.style.background = 'transparent';
                btnUpload.style.color = '#64748B';
                if (uploadSection) uploadSection.style.display = 'none';
                if (pasteSection) pasteSection.style.display = 'block';
                if (textInput) textInput.focus();
            });
        }

        // Paste input listener
        if (textInput) {
            textInput.addEventListener('input', () => {
                const val = textInput.value;
                if (textCounter) textCounter.textContent = `${val.length} / 5000`;
                state.resumeText = val.trim() || null;
                if (state.resumeText) {
                    state.resumeFile = 'Pasted Resume';
                    try {
                        sessionStorage.setItem('mm-resume-name', 'Pasted Resume');
                        sessionStorage.setItem('mm-resume-text', state.resumeText);
                    } catch (_) {}
                } else if (!state.resumeFileObj) {
                    state.resumeFile = null;
                    try {
                        sessionStorage.removeItem('mm-resume-name');
                        sessionStorage.removeItem('mm-resume-text');
                    } catch (_) {}
                }
                updateSummary();
            });
        }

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
            if (errorEl) errorEl.classList.remove('show');
            const isSupported = /\.(pdf|txt|md)$/i.test(file.name) || file.type === 'application/pdf' || file.type.startsWith('text/');
            const under5mb = file.size <= 5 * 1024 * 1024;

            if (!isSupported || !under5mb) {
                if (errorEl) errorEl.classList.add('show');
                return;
            }

            zone.classList.add('parsing');
            const titleEl = zone.querySelector('.dropzone-title');
            if (titleEl) titleEl.textContent = 'Parsing resume text…';
            state.resumeFile = file.name;
            state.resumeFileObj = file;
            try { sessionStorage.setItem('mm-resume-name', file.name); } catch (_) {}

            // Extract plain text from file
            try {
                if (file.name.endsWith('.txt') || file.name.endsWith('.md')) {
                    state.resumeText = await file.text();
                } else {
                    // Extract text chunks from PDF
                    const buffer = await file.arrayBuffer();
                    const bytes = new Uint8Array(buffer);
                    const raw = new TextDecoder('latin1').decode(bytes);
                    const words = raw.match(/[A-Za-z0-9+#.-]{3,}/g) || [];
                    const filtered = words.filter(w => !/^(obj|endobj|stream|endstream|xref|trailer|startxref|Type|Pages|Font|MediaBox|CropBox|Resources)$/i.test(w));
                    state.resumeText = filtered.slice(0, 600).join(' ');
                }
                if (state.resumeText) {
                    try { sessionStorage.setItem('mm-resume-text', state.resumeText); } catch (_) {}
                }
            } catch (err) {
                console.warn('[MockMate] Resume text extraction notice:', err);
                state.resumeText = `Candidate submitted resume: ${file.name}`;
            }

            // Optional Supabase Storage upload
            const client = window.mockmateSupabase;
            if (client && typeof window.isSupabaseConfigured === 'function' && window.isSupabaseConfigured()) {
                try {
                    let userId = null;
                    const { data: { session } } = await client.auth.getSession();
                    if (session && session.user) userId = session.user.id;
                    if (userId) {
                        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
                        const filePath = `${userId}/${Date.now()}_${cleanName}`;
                        const { data: uploadData } = await client.storage.from('resumes').upload(filePath, file, { cacheControl: '3600', upsert: true });
                        if (uploadData) state.resumeUrl = uploadData.path || filePath;
                    }
                } catch (e) {
                    console.warn('Supabase resume upload note:', e);
                }
            }

            setTimeout(() => {
                zone.classList.remove('parsing');
                zone.style.display = 'none';
                if (successEl) successEl.classList.add('show');
                if (nameEl) nameEl.textContent = file.name;
                const wordCount = (state.resumeText || '').split(/\s+/).filter(Boolean).length;
                if (subEl) subEl.textContent = `Attached & parsed (${wordCount} words). Questions will draw on it.`;
                updateSummary();
            }, 500);
        }

        if (removeBtn) {
            removeBtn.addEventListener('click', () => {
                if (successEl) successEl.classList.remove('show');
                zone.style.display = '';
                const titleEl = zone.querySelector('.dropzone-title');
                if (titleEl) titleEl.textContent = 'Drop your resume here, or click to browse';
                input.value = '';
                state.resumeFile = null;
                state.resumeFileObj = null;
                state.resumeUrl = null;
                state.resumeText = null;
                try {
                    sessionStorage.removeItem('mm-resume-name');
                    sessionStorage.removeItem('mm-resume-text');
                } catch (_) {}
                updateSummary();
            });
        }
    }

    // ── Live summary + progress + validation ──
    function updateSummary() {
        setSummary('summaryRole', state.role);
        setSummary('summaryLevel', state.level);
        setSummary('summaryType', state.type);
        setSummary('summaryLength', state.sessionLength + ' min');
        setSummary('summaryFocus', state.focusAreas.length ? state.focusAreas.join(', ') : null, 'Not set');
        const resumeSummary = state.resumeFile || (state.resumeText ? 'Pasted text' : null);
        setSummary('summaryResume', resumeSummary, 'Not linked');
        const jdWords = state.jobDescription ? state.jobDescription.split(/\s+/).filter(Boolean).length : 0;
        setSummary('summaryJD', jdWords ? `${jdWords} words` : null, 'Not added');
        setSummary('summaryPersona', state.persona, 'Default');
        const isOffline = localStorage.getItem('mm_offline_mode') === 'true';
        setSummary('summaryMode', isOffline ? 'Local Offline Mode' : 'Cloud Mode');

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
            return { saved: true, localOnly: true };
        }
        try {
            let userId = null;
            try {
                const { data: { session }, error: authError } = await client.auth.getSession();
                if (!authError && session?.user?.id) userId = session.user.id;
            } catch (_) {}

            const sessionRecord = {
                id: sessionId,
                user_id: userId,
                role: state.role || 'Software Engineer',
                level: state.level || 'Mid-level (3–5 yrs)',
                type: state.type || 'Technical',
                persona: state.persona || 'Supportive',
                session_length: parseInt(state.sessionLength, 10) || 30,
                focus_areas: state.focusAreas || [],
                job_description: state.jobDescription || null,
                resume_url: state.resumeUrl || (state.resumeFile || null),
                resume_name: sessionStorage.getItem('mm-resume-name') || null,
                resume_text: sessionStorage.getItem('mm-resume-text') || null,
                voice: false,
                duration_sec: 0,
                total: 8,
                created_at: new Date().toISOString()
            };

            const { error } = await client.from('interview_sessions').insert(sessionRecord);
            if (error) {
                console.warn('Supabase interview_sessions insert note:', error.message || error);
                // Allow guest or local session to continue even if remote insert had an issue
                return { saved: true, warning: error.message };
            }
            console.log('Session record saved to Supabase:', sessionId);
            return { saved: true };
        } catch (err) {
            console.warn('Supabase session save fallback:', err);
            return { saved: true, warning: err.message };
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
            const resumeIdentifier = state.resumeFile || (state.resumeText ? 'Pasted Resume' : null);
            if (resumeIdentifier) {
                params.set('resume', resumeIdentifier);
            }
            if (localStorage.getItem('mm_offline_mode') === 'true') {
                params.set('offline', '1');
            }
            if (state.jobDescription) {
                try { sessionStorage.setItem('mm-job-description', state.jobDescription); } catch (_) {}
            } else {
                try { sessionStorage.removeItem('mm-job-description'); } catch (_) {}
            }
            if (state.resumeText) {
                try { sessionStorage.setItem('mm-resume-text', state.resumeText); } catch (_) {}
                try { sessionStorage.setItem('mm-resume-name', state.resumeFile || 'Pasted Resume'); } catch (_) {}
            } else {
                try { sessionStorage.removeItem('mm-resume-text'); } catch (_) {}
                try { sessionStorage.removeItem('mm-resume-name'); } catch (_) {}
            }
            window.location.href = 'interview.html?' + params.toString();
        }, TOTAL);
    }

})();
