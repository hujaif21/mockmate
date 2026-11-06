/* MockMate AI — shared animated background (premium-bg.js)
   Include on any page with:  <script src="premium-bg.js" defer></script>
   (premium-bg.css must be loaded too.) Skips pages that already have the layer. */
(() => {
    'use strict';
    if (document.querySelector('.premium-bg')) return;

    const bg = document.createElement('div');
    bg.className = 'premium-bg';
    bg.setAttribute('aria-hidden', 'true');

    let particles = '';
    for (let i = 0; i < 16; i++) {
        const x = 2 + Math.random() * 95, s = [3, 4, 5, 6, 8][i % 5];
        const d = 16 + Math.random() * 14, t = -Math.random() * 30;
        particles += '<i style="--x:' + x.toFixed(0) + '%;--s:' + s + 'px;--d:' + d.toFixed(0) + 's;--t:' + t.toFixed(0) + 's"></i>';
    }
    bg.innerHTML =
        '<div class="pb-aurora pb-a1"></div><div class="pb-aurora pb-a2"></div>' +
        '<div class="pb-aurora pb-a3"></div><div class="pb-aurora pb-a4"></div>' +
        '<div class="pb-grid"></div>' +
        '<div class="pb-particles">' + particles + '</div>' +
        '<div class="pb-noise"></div><div class="pb-shine"></div>';
    document.body.prepend(bg);

    // Gentle mouse parallax (desktop only, respects reduced motion)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (calm || !fine) return;
    let raf = null, px = 0, py = 0;
    window.addEventListener('pointermove', (e) => {
        px = (e.clientX / innerWidth - 0.5) * 2;
        py = (e.clientY / innerHeight - 0.5) * 2;
        if (raf) return;
        raf = requestAnimationFrame(() => {
            bg.style.setProperty('--px', px.toFixed(3));
            bg.style.setProperty('--py', py.toFixed(3));
            raf = null;
        });
    }, { passive: true });
})();
