/* ══════════════════════════════════════════════════════════════
   MockMate AI — Mascot (mascot.js)
   • Starts perched at the top-left corner of the hero title ("Ace")
   • After your first mouse move it flies out and follows the cursor
     everywhere — scrolling down, it comes with you
   • Tilts in 3D toward the direction it moves · click anywhere = it spins
   • Touch screens / reduced-motion: it just stays perched
   Add to any page:  <script src="mascot.js"></script>  (CSS is in style.css)
   Without a .hero-title on the page it starts in the bottom-right corner.
   ══════════════════════════════════════════════════════════════ */
(() => {
    'use strict';
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const title = document.querySelector('.hero-title'); // the bot perches on its top-left corner

    const el = document.createElement('div');
    el.className = 'mm-follower';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="mm-f-float"><div class="mm-f-tilt"><img src="mascot.png" alt="" draggable="false"></div></div><div class="mm-f-shadow"></div>';
    document.body.appendChild(el);
    const tilt = el.querySelector('.mm-f-tilt');

    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    let x = 0, y = 0, px = innerWidth / 2, py = innerHeight / 2;
    let following = false, ready = false;

    function home() {
        if (title) { const r = title.getBoundingClientRect(); return { x: r.left - 14, y: r.top - 30 }; }
        return { x: innerWidth - el.offsetWidth - 24, y: innerHeight - el.offsetHeight - 24 };
    }

    function frame() {
        const W = el.offsetWidth, H = el.offsetHeight;
        const t = following ? { x: px + 40, y: py + 32 } : home();
        // while following, keep it fully on screen
        if (following) { t.x = clamp(t.x, 4, innerWidth - W - 4); t.y = clamp(t.y, 4, innerHeight - H - 4); }
        if (!ready) { x = t.x; y = t.y; ready = true; setTimeout(() => el.classList.add('on'), 1200); } // appears after the title reveal
        const k = following ? 0.15 : 0.4;
        const nx = x + (t.x - x) * k, ny = y + (t.y - y) * k;
        const vx = nx - x, vy = ny - y;
        x = nx; y = ny;
        el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
        if (!calm) tilt.style.transform = `rotateY(${clamp(vx * 2.4, -38, 38).toFixed(1)}deg) rotateZ(${clamp(vx * 0.7, -14, 14).toFixed(1)}deg) rotateX(${clamp(-vy * 1.3, -18, 18).toFixed(1)}deg)`;
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    if (!calm && fine) {
        addEventListener('pointermove', (e) => {
            if (e.pointerType === 'touch') return;
            px = e.clientX; py = e.clientY;
            if (!following) { following = true; el.classList.add('following'); }
        }, { passive: true });
    }
    addEventListener('pointerdown', () => {
        if (calm) return;
        tilt.classList.remove('spin'); void tilt.offsetWidth; tilt.classList.add('spin');
        setTimeout(() => tilt.classList.remove('spin'), 950);
    }, { passive: true });
})();
