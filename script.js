/* ══════════════════════════════════════════════════════════════
   MockMate AI — Premium Motion & Animation Engine
   Powered by GSAP + ScrollTrigger + Vanilla Canvas
   ══════════════════════════════════════════════════════════════ */

(() => {
    'use strict';

    // ─── Reduced Motion Check ───
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    const isMobile = window.innerWidth < 768;

    // ─── Register GSAP Plugins ───
    gsap.registerPlugin(ScrollTrigger);

    // ══════════════════════════════════════════════════
    // 1. CINEMATIC PAGE PRELOADER
    // ══════════════════════════════════════════════════
    function initPreloader() {
        const preloader = document.getElementById('preloader');
        const barFill = document.getElementById('preloaderBarFill');

        if (!preloader) return;

        // Skip on reduced motion
        if (prefersReducedMotion) {
            preloader.remove();
            document.body.classList.remove('loading');
            initAllAnimations();
            return;
        }

        document.body.classList.add('loading');

        // Simulate loading progress
        let progress = 0;
        const interval = setInterval(() => {
            progress += Math.random() * 25 + 10;
            if (progress > 100) progress = 100;
            if (barFill) barFill.style.width = progress + '%';

            if (progress >= 100) {
                clearInterval(interval);
                setTimeout(() => {
                    // Exit animation
                    gsap.to(preloader, {
                        opacity: 0,
                        scale: 1.05,
                        duration: 0.6,
                        ease: 'power3.inOut',
                        onComplete: () => {
                            preloader.classList.add('hidden');
                            document.body.classList.remove('loading');
                            preloader.remove();
                            initAllAnimations();
                        }
                    });
                }, 300);
            }
        }, 120);

        // Safety timeout — max 3s
        setTimeout(() => {
            clearInterval(interval);
            if (barFill) barFill.style.width = '100%';
            preloader.classList.add('hidden');
            document.body.classList.remove('loading');
            setTimeout(() => {
                preloader.remove();
                initAllAnimations();
            }, 500);
        }, 3000);
    }

    // ══════════════════════════════════════════════════
    // 2. HERO TEXT SPLIT & REVEAL
    // ══════════════════════════════════════════════════
    function initHeroTextReveal() {
        const heroTitle = document.querySelector('.hero-title');
        if (!heroTitle) return;
        gsap.set(heroTitle, { opacity: 1 });  

        // Split text into words while preserving HTML structure
        splitTextIntoWords(heroTitle);

        const words = heroTitle.querySelectorAll('.word');
        const badge = document.querySelector('.hero-badge');
        const subtitle = document.querySelector('.hero-subtitle');
        const cta = document.querySelector('.hero-cta');
        const stats = document.querySelector('.hero-stats');
        const visual = document.querySelector('.hero-visual');
        const gradientTexts = heroTitle.querySelectorAll('.gradient-text');

        const tl = gsap.timeline({ delay: 0.1 });

        // Badge drops in
        if (badge) {
            tl.fromTo(badge,
                { opacity: 0, y: -20, scale: 0.9 },
                { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.7)' }
            );
        }

        // Professional Cinematic 3D Reveal
        if (words.length) {
            // Set up 3D perspective
            gsap.set(heroTitle.querySelectorAll('.word-wrap'), { overflow: 'visible', perspective: 1000 });
            
            gsap.set(words, { 
                y: 60, 
                z: -100,
                opacity: 0, 
                rotationX: -70,
                transformOrigin: "top center -50"
            });

            tl.to(words, {
                y: 0,
                z: 0,
                opacity: 1,
                rotationX: 0,
                duration: 1.6,
                stagger: 0.06,
                ease: 'expo.out'
            }, '-=0.2');
        }

        // Subtitle fades in
        if (subtitle) {
            tl.fromTo(subtitle,
                { opacity: 0, y: 20 },
                { opacity: 1, y: 0, duration: 0.7, ease: 'power3.out' },
                '-=0.4'
            );
        }

        // CTA buttons spring in
        if (cta) {
            tl.fromTo(cta.children,
                { opacity: 0, y: 25, scale: 0.95 },
                { opacity: 1, y: 0, scale: 1, duration: 0.6, stagger: 0.12, ease: 'back.out(1.4)' },
                '-=0.3'
            );
        }

        // Stats count up
        if (stats) {
            tl.fromTo(stats,
                { opacity: 0, y: 20 },
                { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', onComplete: initStatCounters },
                '-=0.3'
            );
        }

        // Hero visual rises
        if (visual) {
            tl.fromTo(visual,
                { opacity: 0, y: 60, rotateX: 8 },
                { opacity: 1, y: 0, rotateX: 0, duration: 1, ease: 'power3.out' },
                '-=0.5'
            );
        }
    }

    function splitTextIntoWords(element) {
        const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null);
        const textNodes = [];
        while (walker.nextNode()) {
            textNodes.push(walker.currentNode);
        }

        textNodes.forEach(textNode => {
            const text = textNode.textContent;
            if (!text.trim()) return;

            const fragment = document.createDocumentFragment();
            // Split by spaces but keep the spaces
            const parts = text.split(/(\s+)/);

            parts.forEach(part => {
                if (/^\s+$/.test(part)) {
                    // Preserve whitespace
                    fragment.appendChild(document.createTextNode(part));
                } else if (part) {
                    const wrap = document.createElement('span');
                    wrap.className = 'word-wrap';
                    const word = document.createElement('span');
                    word.className = 'word';
                    word.textContent = part;
                    wrap.appendChild(word);
                    fragment.appendChild(wrap);
                }
            });

            textNode.parentNode.replaceChild(fragment, textNode);
        });
    }

    // ══════════════════════════════════════════════════
    // 3. MESH BACKGROUND SCROLL FADE
    // ══════════════════════════════════════════════════
    function initHeroBackgroundFade() {
        if (prefersReducedMotion) return;
        
        gsap.to('.hero-mesh-bg', {
            opacity: 0,
            ease: 'none',
            scrollTrigger: {
                trigger: '.features-section',
                start: 'top bottom', // Fade starts when features section enters viewport
                end: 'top top',      // Fade completes when features section hits top
                scrub: true
            }
        });
    }

    // ══════════════════════════════════════════════════
    // 4. MAGNETIC BUTTON HOVER
    // ══════════════════════════════════════════════════
    function initMagneticButtons() {
        if (isTouchDevice || prefersReducedMotion) return;

        const magneticElements = document.querySelectorAll('.btn-primary, .btn-outline');

        magneticElements.forEach(btn => {
            btn.addEventListener('mousemove', (e) => {
                const rect = btn.getBoundingClientRect();
                const x = e.clientX - rect.left - rect.width / 2;
                const y = e.clientY - rect.top - rect.height / 2;

                gsap.to(btn, {
                    x: x * 0.15,
                    y: y * 0.15,
                    duration: 0.3,
                    ease: 'power2.out'
                });
            });

            btn.addEventListener('mouseleave', () => {
                gsap.to(btn, {
                    x: 0,
                    y: 0,
                    duration: 0.5,
                    ease: 'elastic.out(1, 0.4)'
                });
            });
        });
    }

    // ══════════════════════════════════════════════════
    // 5. GSAP SCROLL-TRIGGERED SECTION REVEALS
    // ══════════════════════════════════════════════════
    function initScrollReveal() {
        // Section headers — slide up & fade
        gsap.utils.toArray('.section-header.animate-on-scroll').forEach(header => {
            gsap.fromTo(header,
                { opacity: 0, y: 40 },
                {
                    opacity: 1, y: 0,
                    duration: 0.8,
                    ease: 'power3.out',
                    scrollTrigger: {
                        trigger: header,
                        start: 'top 85%',
                        toggleActions: 'play none none none'
                    }
                }
            );
        });

        // Feature cards — staggered cascade with 3D
        const featureCards = gsap.utils.toArray('.feature-card.animate-on-scroll');
        if (featureCards.length) {
            gsap.fromTo(featureCards,
                { opacity: 0, y: 50, rotateX: 8 },
                {
                    opacity: 1, y: 0, rotateX: 0,
                    duration: 0.7,
                    stagger: 0.1,
                    ease: 'power3.out',
                    scrollTrigger: {
                        trigger: '.features-grid',
                        start: 'top 80%',
                        toggleActions: 'play none none none'
                    }
                }
            );
        }

        // Step cards — sequential reveal left to right
        const stepCards = gsap.utils.toArray('.step-card.animate-on-scroll');
        const stepConnectors = gsap.utils.toArray('.step-connector.animate-on-scroll');

        if (stepCards.length) {
            const stepTl = gsap.timeline({
                scrollTrigger: {
                    trigger: '.steps-grid',
                    start: 'top 80%',
                    toggleActions: 'play none none none'
                }
            });

            stepCards.forEach((card, i) => {
                stepTl.fromTo(card,
                    { opacity: 0, y: 40, scale: 0.95 },
                    { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.4)' },
                    i * 0.2
                );

                if (stepConnectors[i]) {
                    stepTl.fromTo(stepConnectors[i],
                        { opacity: 0, scaleX: 0 },
                        { opacity: 1, scaleX: 1, duration: 0.4, ease: 'power2.out' },
                        i * 0.2 + 0.15
                    );
                }
            });
        }

        // Pricing cards — scale up with fade
        const pricingCards = gsap.utils.toArray('.pricing-card.animate-on-scroll');
        if (pricingCards.length) {
            gsap.fromTo(pricingCards,
                { opacity: 0, y: 40, scale: 0.92 },
                {
                    opacity: 1, y: 0, scale: 1,
                    duration: 0.7,
                    stagger: 0.15,
                    ease: 'back.out(1.3)',
                    scrollTrigger: {
                        trigger: '.pricing-grid',
                        start: 'top 80%',
                        toggleActions: 'play none none none'
                    }
                }
            );
        }

        // Testimonial cards — slide from alternating directions
        const testimonialCards = gsap.utils.toArray('.testimonial-card.animate-on-scroll');
        if (testimonialCards.length) {
            testimonialCards.forEach((card, i) => {
                const direction = i % 2 === 0 ? -40 : 40;
                gsap.fromTo(card,
                    { opacity: 0, x: direction, rotateY: direction > 0 ? 5 : -5 },
                    {
                        opacity: 1, x: 0, rotateY: 0,
                        duration: 0.8,
                        ease: 'power3.out',
                        scrollTrigger: {
                            trigger: card,
                            start: 'top 85%',
                            toggleActions: 'play none none none'
                        }
                    }
                );
            });
        }

        // CTA card — scale up with glow intensification
        const ctaCard = document.querySelector('.cta-card.animate-on-scroll');
        if (ctaCard) {
            gsap.fromTo(ctaCard,
                { opacity: 0, scale: 0.9, y: 30 },
                {
                    opacity: 1, scale: 1, y: 0,
                    duration: 0.9,
                    ease: 'power3.out',
                    scrollTrigger: {
                        trigger: ctaCard,
                        start: 'top 85%',
                        toggleActions: 'play none none none'
                    }
                }
            );

            // CTA glow intensifies on scroll
            const ctaGlow = ctaCard.querySelector('.cta-glow');
            if (ctaGlow) {
                gsap.fromTo(ctaGlow,
                    { scale: 0.8, opacity: 0 },
                    {
                        scale: 1.2, opacity: 1,
                        duration: 1.2,
                        ease: 'power2.out',
                        scrollTrigger: {
                            trigger: ctaCard,
                            start: 'top 80%',
                            toggleActions: 'play none none none'
                        }
                    }
                );
            }
        }

        // Trusted section label
        const trustedLabel = document.querySelector('.trusted-label.animate-on-scroll');
        if (trustedLabel) {
            gsap.fromTo(trustedLabel,
                { opacity: 0, y: 20 },
                {
                    opacity: 1, y: 0,
                    duration: 0.7,
                    ease: 'power3.out',
                    scrollTrigger: {
                        trigger: trustedLabel,
                        start: 'top 90%',
                        toggleActions: 'play none none none'
                    }
                }
            );
        }
    }

    // ══════════════════════════════════════════════════
    // 6. PARALLAX DEPTH LAYERS
    // ══════════════════════════════════════════════════
    function initParallax() {
        if (prefersReducedMotion || isMobile) return;

        const glow1 = document.querySelector('.hero-glow-1');
        const glow2 = document.querySelector('.hero-glow-2');
        const gridPattern = document.querySelector('.hero-grid-pattern');

        if (glow1) {
            gsap.to(glow1, {
                y: 150,
                ease: 'none',
                scrollTrigger: {
                    trigger: '.hero',
                    start: 'top top',
                    end: 'bottom top',
                    scrub: 1
                }
            });
        }

        if (glow2) {
            gsap.to(glow2, {
                y: 200,
                ease: 'none',
                scrollTrigger: {
                    trigger: '.hero',
                    start: 'top top',
                    end: 'bottom top',
                    scrub: 1
                }
            });
        }

        if (gridPattern) {
            gsap.to(gridPattern, {
                y: 60,
                ease: 'none',
                scrollTrigger: {
                    trigger: '.hero',
                    start: 'top top',
                    end: 'bottom top',
                    scrub: 1
                }
            });
        }

        // Browser mockup parallax
        const browserMockup = document.querySelector('.browser-mockup');
        if (browserMockup) {
            gsap.to(browserMockup, {
                y: -30,
                ease: 'none',
                scrollTrigger: {
                    trigger: '.hero-visual',
                    start: 'top bottom',
                    end: 'bottom top',
                    scrub: 1
                }
            });
        }
    }

    // ══════════════════════════════════════════════════
    // 7. CUSTOM CURSOR GLOW FOLLOWER
    // ══════════════════════════════════════════════════
    function initCursorFollower() {
        if (isTouchDevice || prefersReducedMotion || isMobile) return;

        const dot = document.getElementById('cursorFollower');
        const ring = document.getElementById('cursorFollowerRing');
        if (!dot || !ring) return;

        let mouseX = 0, mouseY = 0;
        let dotX = 0, dotY = 0;
        let ringX = 0, ringY = 0;

        // Show cursor elements
        setTimeout(() => {
            dot.classList.add('active');
            ring.classList.add('active');
        }, 500);

        document.addEventListener('mousemove', (e) => {
            mouseX = e.clientX;
            mouseY = e.clientY;
        });

        // Hover states for interactive elements
        const interactiveElements = document.querySelectorAll('a, button, .btn-primary, .btn-outline, .btn-ghost, .feature-card, .pricing-card, .testimonial-card');

        interactiveElements.forEach(el => {
            el.addEventListener('mouseenter', () => {
                dot.classList.add('hovering');
                ring.classList.add('hovering');
            });
            el.addEventListener('mouseleave', () => {
                dot.classList.remove('hovering');
                ring.classList.remove('hovering');
            });
        });

        // Click feedback
        document.addEventListener('mousedown', () => {
            dot.classList.add('clicking');
            ring.classList.add('clicking');
        });
        document.addEventListener('mouseup', () => {
            dot.classList.remove('clicking');
            ring.classList.remove('clicking');
        });

        // Smooth follow with lerp
        function updateCursor() {
            // Dot follows closely
            dotX += (mouseX - dotX) * 0.2;
            dotY += (mouseY - dotY) * 0.2;
            dot.style.left = dotX + 'px';
            dot.style.top = dotY + 'px';

            // Ring follows with more lag
            ringX += (mouseX - ringX) * 0.08;
            ringY += (mouseY - ringY) * 0.08;
            ring.style.left = ringX + 'px';
            ring.style.top = ringY + 'px';

            requestAnimationFrame(updateCursor);
        }

        requestAnimationFrame(updateCursor);
    }

    // ══════════════════════════════════════════════════
    // 8. ANIMATED STAT COUNTERS (GSAP-powered)
    // ══════════════════════════════════════════════════
    function initStatCounters() {
        const statNumbers = document.querySelectorAll('.stat-number[data-count]');

        statNumbers.forEach(stat => {
            const target = parseFloat(stat.dataset.count);
            const isDecimal = target % 1 !== 0;
            const obj = { val: 0 };

            gsap.to(obj, {
                val: target,
                duration: 2.2,
                ease: 'power3.out',
                onUpdate: () => {
                    if (isDecimal) {
                        stat.textContent = obj.val.toFixed(1);
                    } else {
                        stat.textContent = Math.floor(obj.val).toLocaleString();
                    }
                }
            });
        });
    }

    // ══════════════════════════════════════════════════
    // 9. NAVBAR SCROLL EFFECT
    // ══════════════════════════════════════════════════
    function initNavbar() {
        const navbar = document.getElementById('navbar');
        if (!navbar) return;

        window.addEventListener('scroll', () => {
            if (window.scrollY > 50) {
                navbar.classList.add('scrolled');
            } else {
                navbar.classList.remove('scrolled');
            }
        }, { passive: true });
    }

    // ══════════════════════════════════════════════════
    // 10. MOBILE NAVIGATION
    // ══════════════════════════════════════════════════
    function initMobileNav() {
        const mobileToggle = document.getElementById('mobileToggle');
        const navLinks = document.getElementById('navLinks');

        if (!mobileToggle) return;

        mobileToggle.addEventListener('click', () => {
            navLinks.classList.toggle('mobile-open');

            const navActions = document.querySelector('.nav-actions');
            if (navActions) navActions.classList.toggle('mobile-open');

            mobileToggle.classList.toggle('active');
            const spans = mobileToggle.querySelectorAll('span');
            if (mobileToggle.classList.contains('active')) {
                spans[0].style.transform = 'rotate(45deg) translate(5px, 5px)';
                spans[1].style.opacity = '0';
                spans[2].style.transform = 'rotate(-45deg) translate(5px, -5px)';
            } else {
                spans[0].style.transform = '';
                spans[1].style.opacity = '';
                spans[2].style.transform = '';
            }
        });
    }

    // ══════════════════════════════════════════════════
    // 11. SMOOTH SCROLL FOR ANCHOR LINKS
    // ══════════════════════════════════════════════════
    function initSmoothScroll() {
        const navbar = document.getElementById('navbar');
        const navLinks = document.getElementById('navLinks');

        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            anchor.addEventListener('click', function (e) {
                const targetId = this.getAttribute('href');
                if (targetId === '#') return;

                e.preventDefault();
                const targetElement = document.querySelector(targetId);
                if (targetElement) {
                    const navHeight = navbar ? navbar.offsetHeight : 0;
                    const targetPosition = targetElement.offsetTop - navHeight - 20;

                    window.scrollTo({
                        top: targetPosition,
                        behavior: 'smooth'
                    });

                    // Close mobile nav if open
                    if (navLinks) navLinks.classList.remove('mobile-open');
                    const navActions = document.querySelector('.nav-actions');
                    if (navActions) navActions.classList.remove('mobile-open');
                }
            });
        });
    }

    // ══════════════════════════════════════════════════
    // 12. FEATURE CARD ICON HOVER ANIMATION
    // ══════════════════════════════════════════════════
    function initCardHoverEffects() {
        if (prefersReducedMotion) return;

        const featureCards = document.querySelectorAll('.feature-card');
        featureCards.forEach(card => {
            const icon = card.querySelector('.feature-icon');
            if (!icon) return;

            card.addEventListener('mouseenter', () => {
                gsap.to(icon, {
                    scale: 1.1,
                    rotation: 5,
                    duration: 0.4,
                    ease: 'back.out(2)'
                });
            });

            card.addEventListener('mouseleave', () => {
                gsap.to(icon, {
                    scale: 1,
                    rotation: 0,
                    duration: 0.3,
                    ease: 'power2.out'
                });
            });
        });

        // Step icon hover
        const stepIconWraps = document.querySelectorAll('.step-icon-wrap');
        stepIconWraps.forEach(wrap => {
            wrap.addEventListener('mouseenter', () => {
                gsap.to(wrap, {
                    scale: 1.1,
                    boxShadow: '0 8px 30px rgba(108, 99, 255, 0.2)',
                    duration: 0.4,
                    ease: 'back.out(2)'
                });
            });
            wrap.addEventListener('mouseleave', () => {
                gsap.to(wrap, {
                    scale: 1,
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.06)',
                    duration: 0.3,
                    ease: 'power2.out'
                });
            });
        });
    }

    // ══════════════════════════════════════════════════
    // INIT: ORCHESTRATE ALL ANIMATIONS
    // ══════════════════════════════════════════════════
    function initAllAnimations() {
        initHeroTextReveal();
        initHeroBackgroundFade(); // CSS Mesh scroll transition
        initMagneticButtons();
        initScrollReveal();
        initParallax();
        initCursorFollower();
        initCardHoverEffects();
    }

    // ══════════════════════════════════════════════════
    // AUTH: USER PROFILE IN NAVBAR
    // ══════════════════════════════════════════════════
    function initUserNavbar() {
        const userWrap = document.getElementById('navUserWrap');
        const loginBtn = document.getElementById('loginBtn');
        const signupBtn = document.getElementById('signupBtn');
        const avatarEl = document.getElementById('navAvatar');
        const usernameEl = document.getElementById('navUsername');
        const logoutBtn = document.getElementById('navLogoutBtn');

        if (!userWrap || !loginBtn || !signupBtn) return;

        function renderUser(user) {
            if (user && (user.name || user.email)) {
                const displayName = String(user.name || user.email.split('@')[0]).trim().split(/\s+/)[0];
                if (usernameEl) usernameEl.textContent = displayName;
                if (avatarEl) avatarEl.textContent = displayName[0].toUpperCase();
                userWrap.style.display = 'inline-flex';
                loginBtn.style.display = 'none';
                signupBtn.style.display = 'none';
            } else {
                userWrap.style.display = 'none';
                loginBtn.style.display = '';
                signupBtn.style.display = '';
            }
        }

        // 1. Initial immediate check from local storage (zero flicker, zero dependencies)
        let storedUser = null;
        try {
            const raw = localStorage.getItem('mm-user') || sessionStorage.getItem('mm-user');
            storedUser = raw ? JSON.parse(raw) : null;
        } catch (_) {}
        renderUser(storedUser);

        // 2. Real-time check from Supabase ONLY if explicitly configured
        if (window.mockmateSupabase && typeof window.isSupabaseConfigured === 'function' && window.isSupabaseConfigured()) {
            window.mockmateSupabase.auth.getSession().then(({ data: { session } }) => {
                if (session && session.user) {
                    const name = session.user.user_metadata?.name || 
                                 session.user.user_metadata?.full_name || 
                                 (storedUser ? storedUser.name : session.user.email.split('@')[0]);
                    const userObj = { id: session.user.id, name, email: session.user.email };
                    try { localStorage.setItem('mm-user', JSON.stringify(userObj)); } catch (_) {}
                    renderUser(userObj);
                } else if (!storedUser) {
                    renderUser(null);
                }
            });

            window.mockmateSupabase.auth.onAuthStateChange((event, session) => {
                if (event === 'SIGNED_IN' && session && session.user) {
                    const name = session.user.user_metadata?.name || 
                                 session.user.user_metadata?.full_name || 
                                 session.user.email.split('@')[0];
                    const userObj = { id: session.user.id, name, email: session.user.email };
                    try { localStorage.setItem('mm-user', JSON.stringify(userObj)); } catch (_) {}
                    renderUser(userObj);
                } else if (event === 'SIGNED_OUT') {
                    renderUser(null);
                }
            });
        }

        // 3. Logout action
        if (logoutBtn) {
            logoutBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                if (typeof window.mockmateSignOut === 'function') {
                    await window.mockmateSignOut();
                } else {
                    localStorage.removeItem('mm-user');
                    sessionStorage.removeItem('mm-user');
                }
                renderUser(null);
            });
        }
    }

    // ─── Start everything on DOM ready ───
    document.addEventListener('DOMContentLoaded', () => {
        initNavbar();
        initMobileNav();
        initSmoothScroll();
        initPreloader();
        initUserNavbar();
    });

})();
