/* ==========================================================================
   CINEMATIC STAR-PARTICLE INTRO SEQUENCE
   Phase 1: Single luminous star -> Phase 2: SS -> Phase 3: 3D Star field ->
   Phase 4: SUSHANTH SAPARE -> Phase 5: Smooth dissolve reveal into portfolio
   ========================================================================== */

(function () {
    'use strict';

    window.__ssIntroBooted = true;

    const REDUCED_MOTION = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const HAS_FINE_POINTER = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    // Phase timeline (seconds)
    const T_P1_END = 1.65;   // Single luminous 8-point star fades in, shimmers & pulses
    const T_P2_GATHER = 2.90;// Particles gather into SS
    const T_P2_END = 3.85;   // Brief hold on SS
    const T_P3_SPREAD = 5.00;// Dispersal into 3D expanding star field
    const T_P3_END = 5.50;   // Transition curvature begins gathering toward name
    const T_P4_GATHER = 6.85;// Particles assemble into SUSHANTH SAPARE
    const T_P4_END = 7.90;   // Climax hold on completed name
    const T_P5_END = 10.60;  // 2.7s gentle star dissolve + blur-to-sharp reveal complete

    let state = {
        running: false,
        rafId: 0,
        startTime: 0,
        lastFrameTime: 0,
        width: 0,
        height: 0,
        dpr: 1,
        particles: [],
        bgStars: [],
        targetsSS: [],
        targetsName: [],
        centerIndexMap: [],
        sprites: null,
        pointerX: 0,
        pointerY: 0,
        smoothPX: 0,
        smoothPY: 0,
        revealingStarted: false,
        finishTimer: 0,
        skipTimer: 0,
        resizeHandler: null,
        pointerHandler: null,
        keyHandler: null
    };

    function clearIntroClasses() {
        const root = document.documentElement;
        root.classList.remove('intro-pending', 'intro-active', 'intro-revealing');
    }

    function shouldAutoPlay() {
        return !REDUCED_MOTION;
    }

    // ----------------------------------------------------------------------
    // Monochrome Star Sprite Cache (High FPS without per-particle gradients)
    // ----------------------------------------------------------------------
    function createStarSprites() {
        function makeRadial(size, innerHex, midRGBA) {
            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            const g = c.getContext('2d');
            const half = size / 2;
            const grad = g.createRadialGradient(half, half, 0, half, half, half);
            grad.addColorStop(0, innerHex);
            grad.addColorStop(0.24, '#FFFFFF');
            grad.addColorStop(0.42, midRGBA);
            grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            g.fillStyle = grad;
            g.fillRect(0, 0, size, size);
            return c;
        }

        function makeCrossStar(size, flareWidth) {
            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            const g = c.getContext('2d');
            const half = size / 2;

            const glow = g.createRadialGradient(half, half, 0, half, half, half * 0.9);
            glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
            glow.addColorStop(0.14, 'rgba(255, 255, 255, 0.92)');
            glow.addColorStop(0.36, 'rgba(218, 224, 235, 0.34)');
            glow.addColorStop(0.68, 'rgba(170, 180, 198, 0.08)');
            glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
            g.fillStyle = glow;
            g.fillRect(0, 0, size, size);

            // Delicate cardinal diffraction spikes (strictly monochrome optical light)
            g.save();
            g.translate(half, half);
            for (let i = 0; i < 2; i++) {
                const flare = g.createLinearGradient(-half, 0, half, 0);
                flare.addColorStop(0, 'rgba(255,255,255,0)');
                flare.addColorStop(0.38, 'rgba(230,236,245,0.28)');
                flare.addColorStop(0.5, 'rgba(255,255,255,1)');
                flare.addColorStop(0.62, 'rgba(230,236,245,0.28)');
                flare.addColorStop(1, 'rgba(255,255,255,0)');
                g.fillStyle = flare;
                g.fillRect(-half, -flareWidth / 2, size, flareWidth);
                g.rotate(Math.PI / 2);
            }
            // Faint diagonal micro-rays for optical prism realism
            g.rotate(Math.PI / 4);
            for (let i = 0; i < 2; i++) {
                const diag = g.createLinearGradient(-half * 0.55, 0, half * 0.55, 0);
                diag.addColorStop(0, 'rgba(255,255,255,0)');
                diag.addColorStop(0.5, 'rgba(235,240,248,0.42)');
                diag.addColorStop(1, 'rgba(255,255,255,0)');
                g.fillStyle = diag;
                g.fillRect(-half * 0.55, -flareWidth * 0.35, size * 0.55, flareWidth * 0.7);
                g.rotate(Math.PI / 2);
            }
            g.restore();
            return c;
        }

        return {
            point: makeRadial(36, '#FFFFFF', 'rgba(226, 232, 240, 0.34)'),
            silver: makeRadial(36, '#EEF2F7', 'rgba(182, 192, 208, 0.28)'),
            flare: makeCrossStar(64, 2.2)
        };
    }

    // ----------------------------------------------------------------------
    // Offscreen Text Rasterizer -> Contour-Weighted + Stratified Coordinates
    // ----------------------------------------------------------------------
    function sampleTextTargets(lines, maxWidthPx, maxHeightPx, desiredCount, minFontPx, maxFontPx, letterSpacingRatio) {
        const off = document.createElement('canvas');
        const ctx = off.getContext('2d', { willReadFrequently: true });
        if (!ctx) return [];

        const w = Math.max(300, Math.min(1800, Math.round(state.width)));
        const h = Math.max(300, Math.min(1200, Math.round(state.height)));
        off.width = w;
        off.height = h;

        const fontFamily = "'Bebas Neue', Impact, 'Arial Narrow', sans-serif";
        let fontSize = maxFontPx;

        // Measure and fit all lines cleanly inside maxWidthPx / maxHeightPx
        for (let iter = 0; iter < 18; iter++) {
            ctx.font = `400 ${fontSize}px ${fontFamily}`;
            let widest = 0;
            for (const line of lines) {
                const baseW = ctx.measureText(line).width;
                const extraTracking = Math.max(0, line.length - 1) * fontSize * letterSpacingRatio;
                widest = Math.max(widest, baseW + extraTracking);
            }
            const totalH = lines.length * fontSize * 0.92 + (lines.length - 1) * fontSize * 0.14;
            if ((widest <= maxWidthPx && totalH <= maxHeightPx) || fontSize <= minFontPx) {
                break;
            }
            const scaleW = maxWidthPx / Math.max(1, widest);
            const scaleH = maxHeightPx / Math.max(1, totalH);
            fontSize = Math.max(minFontPx, Math.floor(fontSize * Math.min(scaleW, scaleH) * 0.96));
        }

        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#FFFFFF';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.font = `400 ${fontSize}px ${fontFamily}`;

        const lineAdvance = fontSize * 1.02;
        const startY = h / 2 - ((lines.length - 1) * lineAdvance) / 2;

        lines.forEach((line, idx) => {
            const chars = Array.from(line);
            const tracking = fontSize * letterSpacingRatio;
            const charWidths = chars.map((ch) => ctx.measureText(ch).width);
            const totalW = charWidths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * tracking;
            let cursorX = (w - totalW) / 2;
            const cy = startY + idx * lineAdvance;

            chars.forEach((ch, cIdx) => {
                ctx.fillText(ch, cursorX, cy);
                cursorX += charWidths[cIdx] + tracking;
            });
        });

        const img = ctx.getImageData(0, 0, w, h);
        const data = img.data;

        const edgePts = [];
        const fillPts = [];
        const step = w < 640 ? 2 : 3;

        let minX = w, maxX = 0, minY = h, maxY = 0;

        for (let y = 1; y < h - 1; y += step) {
            const row = y * w;
            for (let x = 1; x < w - 1; x += step) {
                const alpha = data[(row + x) * 4 + 3];
                if (alpha > 110) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;

                    const leftA = data[(row + x - step) * 4 + 3];
                    const rightA = data[(row + x + step) * 4 + 3];
                    const upA = data[((y - step) * w + x) * 4 + 3];
                    const downA = data[((y + step) * w + x) * 4 + 3];
                    const isEdge = leftA < 90 || rightA < 90 || upA < 90 || downA < 90;

                    const jitterX = (Math.random() - 0.5) * step * 0.75;
                    const jitterY = (Math.random() - 0.5) * step * 0.75;
                    const pt = { x: x + jitterX, y: y + jitterY, isEdge };

                    if (isEdge) edgePts.push(pt);
                    else fillPts.push(pt);
                }
            }
        }

        if (!edgePts.length && !fillPts.length) return [];

        // Geometrically re-center sampled points onto live viewport center
        const cxOffset = state.width / 2 - (minX + maxX) / 2;
        const cyOffset = state.height / 2 - (minY + maxY) / 2;

        shuffle(edgePts);
        shuffle(fillPts);

        // Favor crisp glyph contours (~58%) + solid interior luminosity (~42%)
        const targetEdgeCount = Math.min(edgePts.length, Math.round(desiredCount * 0.58));
        const selected = [];
        for (let i = 0; i < targetEdgeCount; i++) {
            const src = edgePts[i];
            selected.push({
                x: src.x + cxOffset,
                y: src.y + cyOffset,
                isEdge: true
            });
        }

        const remaining = desiredCount - selected.length;
        const combinedPool = fillPts.concat(edgePts.slice(targetEdgeCount));

        for (let i = 0; i < remaining; i++) {
            const src = combinedPool[i % Math.max(1, combinedPool.length)];
            if (!src) break;
            const wrapJitter = i >= combinedPool.length ? (Math.random() - 0.5) * 2.2 : 0;
            selected.push({
                x: src.x + cxOffset + wrapJitter,
                y: src.y + cyOffset + wrapJitter,
                isEdge: src.isEdge
            });
        }

        return selected;
    }

    function shuffle(arr) {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
    }

    // ----------------------------------------------------------------------
    // Easing & Vector Helpers
    // ----------------------------------------------------------------------
    function clamp01(v) {
        return v < 0 ? 0 : v > 1 ? 1 : v;
    }

    function easeInOutCubic(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    function easeOutQuart(t) {
        return 1 - Math.pow(1 - t, 4);
    }

    function smoothstep(edge0, edge1, x) {
        const t = clamp01((x - edge0) / (edge1 - edge0));
        return t * t * (3 - 2 * t);
    }

    // ----------------------------------------------------------------------
    // Scene Setup & Particle Population
    // ----------------------------------------------------------------------
    function buildSceneData() {
        const w = state.width;
        const h = state.height;
        const isMobile = w < 768;
        const cores = navigator.hardwareConcurrency || 4;
        const lowPower = isMobile && cores <= 4;

        const ssCount = isMobile ? (lowPower ? 580 : 720) : w < 1200 ? 1050 : 1300;
        const nameCount = isMobile ? (lowPower ? 1200 : 1550) : w < 1200 ? 2250 : 2850;
        const bgCount = isMobile ? 110 : 240;

        // Phase 2 monogram "SS"
        const ssWidth = isMobile ? w * 0.62 : Math.min(w * 0.34, 420);
        const ssHeight = h * 0.42;
        const ssTargets = sampleTextTargets(
            ['SS'],
            ssWidth,
            ssHeight,
            ssCount,
            isMobile ? 96 : 130,
            isMobile ? 190 : 300,
            0.055
        );

        // Phase 4 full name "SUSHANTH" / "SAPARE" aligned with hero composition
        const nameMaxW = isMobile ? w * 0.86 : Math.min(w * 0.80, 1120);
        const nameMaxH = h * (isMobile ? 0.36 : 0.46);
        const nameTargets = sampleTextTargets(
            ['SUSHANTH', 'SAPARE'],
            nameMaxW,
            nameMaxH,
            nameCount,
            isMobile ? 54 : 88,
            isMobile ? 112 : 205,
            0.06
        );

        // Order targets spatially by angle/distance so particle morph streams smoothly
        const cx = w / 2;
        const cy = h / 2;
        ssTargets.sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
        nameTargets.sort((a, b) => (a.x - b.x) * 0.45 + (a.y - b.y) * 0.55);

        state.targetsSS = ssTargets;
        state.targetsName = nameTargets;

        const maxRadius = Math.hypot(w, h) * 0.62;
        const particles = [];

        for (let i = 0; i < nameCount; i++) {
            const isPrimarySS = i < ssCount;
            const tSS = ssTargets[i % Math.max(1, ssTargets.length)] || { x: cx, y: cy, isEdge: true };
            const tName = nameTargets[i % Math.max(1, nameTargets.length)] || { x: cx, y: cy, isEdge: true };

            // Starfield 3D dispersion coordinate around screen space
            const angle = Math.random() * Math.PI * 2;
            const depth = 0.25 + Math.random() * 1.35; // 3D depth multiplier
            const spreadDist = (0.14 + Math.pow(Math.random(), 0.65) * 0.90) * maxRadius;
            const fieldX = cx + Math.cos(angle) * spreadDist;
            const fieldY = cy + Math.sin(angle) * spreadDist * (h / Math.max(w, 1) * 0.85 + 0.25);

            // Ejection spiral from central star
            const ejectAngle = Math.atan2(tSS.y - cy, tSS.x - cx) + (Math.random() - 0.5) * 1.1;
            const ejectDist = 18 + Math.random() * 95;

            const rnd = Math.random();
            const spriteType = rnd < 0.08 ? 'flare' : rnd < 0.45 ? 'silver' : 'point';

            particles.push({
                isPrimarySS,
                // Coordinates along trajectory milestones
                ejectX: cx + Math.cos(ejectAngle) * ejectDist,
                ejectY: cy + Math.sin(ejectAngle) * ejectDist,
                ssX: isPrimarySS ? tSS.x : fieldX * 0.35 + cx * 0.65,
                ssY: isPrimarySS ? tSS.y : fieldY * 0.35 + cy * 0.65,
                fieldX: fieldX,
                fieldY: fieldY,
                fieldZ: depth,
                driftVX: Math.cos(angle) * (14 + Math.random() * 34) * (depth * 0.7),
                driftVY: Math.sin(angle) * (12 + Math.random() * 28) * (depth * 0.7),
                nameX: tName.x,
                nameY: tName.y,
                dissolveVX: ((tName.x - cx) / Math.max(w * 0.3, 1)) * (25 + Math.random() * 45) + (Math.random() - 0.5) * 28,
                dissolveVY: -18 - Math.random() * 42 + ((tName.y - cy) / Math.max(h * 0.3, 1)) * 22,

                // Visual characteristics
                spriteType,
                baseSize: spriteType === 'flare' ? (isMobile ? 9.5 : 12.5) : (isMobile ? 4.8 : 6.0) + Math.random() * 4.2,
                brightness: tName.isEdge ? 0.88 + Math.random() * 0.12 : 0.68 + Math.random() * 0.30,
                twinkleSpeed: 2.2 + Math.random() * 4.5,
                twinklePhase: Math.random() * Math.PI * 2,
                orbitRadius: 0.4 + Math.random() * 1.15,
                emitDelay: Math.random() * 0.36, // staggered emission from Phase 1 star
                curlSign: Math.random() < 0.5 ? 1 : -1,
                curlAmp: (18 + Math.random() * 52) * (isMobile ? 0.6 : 1)
            });
        }

        state.particles = particles;

        // Deeper background starfield for Phase 3–5 cinematic depth
        const bgStars = [];
        for (let i = 0; i < bgCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = (0.06 + Math.random() * 0.78) * maxRadius;
            const z = 0.25 + Math.random() * 0.9;
            bgStars.push({
                x: cx + Math.cos(angle) * radius,
                y: cy + Math.sin(angle) * radius * (h / Math.max(w, 1)),
                vx: Math.cos(angle) * (6 + Math.random() * 18) * z,
                vy: Math.sin(angle) * (6 + Math.random() * 18) * z,
                z,
                size: 2.6 + z * 4.2,
                alpha: 0.24 + z * 0.56,
                twinkleSpeed: 1.4 + Math.random() * 3.0,
                twinklePhase: Math.random() * Math.PI * 2,
                spriteType: Math.random() < 0.45 ? 'silver' : 'point'
            });
        }
        state.bgStars = bgStars;
    }

    // ----------------------------------------------------------------------
    // Sharp 8-Point Luminous Star Renderer (Phase 1 -> emits particles)
    // ----------------------------------------------------------------------
    function traceTaperedSpike(ctx, length, halfWidth) {
        ctx.beginPath();
        ctx.moveTo(0, -length);
        ctx.quadraticCurveTo(halfWidth * 0.16, -halfWidth * 0.16, halfWidth, 0);
        ctx.quadraticCurveTo(halfWidth * 0.16, halfWidth * 0.16, 0, length);
        ctx.quadraticCurveTo(-halfWidth * 0.16, halfWidth * 0.16, -halfWidth, 0);
        ctx.quadraticCurveTo(-halfWidth * 0.16, -halfWidth * 0.16, 0, -length);
        ctx.closePath();
    }

    function drawHeroStar(ctx, cx, cy, t) {
        if (t > 2.30) return;

        // Gradual emergence -> gentle pulse -> brief emission swell -> clean fade
        const fadeIn = smoothstep(0.05, 0.85, t);
        const pulse = t >= 0.85 && t <= 1.75
            ? 1 + 0.16 * Math.sin(((t - 0.85) / 0.9) * Math.PI * 2)
            : 1;
        const burst = t >= T_P1_END && t <= 2.00
            ? 1 + 0.28 * Math.sin(((t - T_P1_END) / 0.35) * Math.PI)
            : 1;
        const fadeOut = 1 - smoothstep(1.68, 2.30, t);
        const alpha = fadeIn * fadeOut;
        if (alpha <= 0.005) return;

        const isMobile = state.width < 768;
        const shimmer = 0.93 + 0.07 * Math.sin(t * 7.2) * Math.cos(t * 4.1);
        const shimmerDiag = 0.90 + 0.10 * Math.cos(t * 6.4);
        const scale = pulse * burst * shimmer;

        const primaryLen = (isMobile ? 96 : 138) * scale;
        const primaryWaist = (isMobile ? 5.0 : 7.0) * (0.9 + 0.1 * pulse);
        const diagLen = (isMobile ? 50 : 72) * pulse * shimmerDiag;
        const diagWaist = isMobile ? 3.2 : 4.4;
        const streakLen = primaryLen * 1.48;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.globalCompositeOperation = 'lighter';

        // 1. Restrained ambient halo behind rays (keeps star silhouette sharp)
        const auraR = (isMobile ? 44 : 62) * pulse;
        const aura = ctx.createRadialGradient(0, 0, 0, 0, 0, auraR);
        aura.addColorStop(0, `rgba(255, 255, 255, ${(0.34 * alpha).toFixed(3)})`);
        aura.addColorStop(0.35, `rgba(215, 224, 238, ${(0.12 * alpha).toFixed(3)})`);
        aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, Math.PI * 2);
        ctx.fill();

        // 2. Fine delicate cardinal light streaks
        ctx.globalAlpha = clamp01(alpha * 0.55);
        for (let i = 0; i < 2; i++) {
            const streakGrad = ctx.createLinearGradient(0, -streakLen, 0, streakLen);
            streakGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
            streakGrad.addColorStop(0.35, 'rgba(225, 232, 244, 0.35)');
            streakGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
            streakGrad.addColorStop(0.65, 'rgba(225, 232, 244, 0.35)');
            streakGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = streakGrad;
            ctx.fillRect(-0.6, -streakLen, 1.2, streakLen * 2);
            ctx.rotate(Math.PI / 2);
        }

        // 3. Four 45° secondary diagonal diamond rays (silver-white)
        ctx.save();
        ctx.rotate(Math.PI / 4);
        ctx.globalAlpha = clamp01(alpha * 0.72);
        for (let i = 0; i < 2; i++) {
            const diagGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, diagLen);
            diagGrad.addColorStop(0, '#FFFFFF');
            diagGrad.addColorStop(0.35, 'rgba(228, 234, 244, 0.85)');
            diagGrad.addColorStop(0.85, 'rgba(185, 196, 214, 0.16)');
            diagGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = diagGrad;
            traceTaperedSpike(ctx, diagLen, diagWaist);
            ctx.fill();
            ctx.rotate(Math.PI / 2);
        }
        ctx.restore();

        // 4. Four sharp primary cardinal star rays
        ctx.globalAlpha = clamp01(alpha);
        for (let i = 0; i < 2; i++) {
            const primGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, primaryLen);
            primGrad.addColorStop(0, '#FFFFFF');
            primGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.96)');
            primGrad.addColorStop(0.68, 'rgba(218, 226, 238, 0.44)');
            primGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = primGrad;
            traceTaperedSpike(ctx, primaryLen, primaryWaist);
            ctx.fill();
            ctx.rotate(Math.PI / 2);
        }

        // 5. Crisp compact incandescent core
        const coreR = (isMobile ? 4.5 : 6.2) * pulse;
        const coreGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, coreR * 2.2);
        coreGrad.addColorStop(0, '#FFFFFF');
        coreGrad.addColorStop(0.42, 'rgba(255, 255, 255, 0.95)');
        coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(0, 0, coreR * 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    // ----------------------------------------------------------------------
    // Per-Frame Render Loop
    // ----------------------------------------------------------------------
    function drawSceneAtTime(t, triggerDOMEffects) {
        const canvas = document.getElementById('introCanvas');
        if (!canvas) {
            if (triggerDOMEffects) finishIntro();
            return;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            if (triggerDOMEffects) finishIntro();
            return;
        }

        const w = state.width;
        const h = state.height;
        const cx = w / 2;
        const cy = h / 2;

        // Smooth subtle pointer parallax (desktop fine pointer only)
        if (HAS_FINE_POINTER) {
            state.smoothPX += (state.pointerX - state.smoothPX) * 0.06;
            state.smoothPY += (state.pointerY - state.smoothPY) * 0.06;
        }

        // Backdrop: pure black during Phases 1-4; gradually turns transparent in Phase 5
        // so bright dispersing star particles remain vivid over the emerging portfolio
        ctx.clearRect(0, 0, w, h);
        const phase5BgFade = t >= T_P4_END
            ? 1 - smoothstep(T_P4_END + 0.15, T_P5_END - 0.35, t)
            : 1;
        if (phase5BgFade > 0.005) {
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = phase5BgFade;
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, w, h);
            ctx.globalAlpha = 1;
        }

        // Trigger Phase 5 DOM crossfade at T_P4_END
        if (triggerDOMEffects && t >= T_P4_END && !state.revealingStarted) {
            triggerRevealPhase();
        }

        if (triggerDOMEffects && t >= T_P5_END) {
            finishIntro();
            return;
        }

        // Phase 1 Hero Star
        drawHeroStar(ctx, cx + state.smoothPX * 3, cy + state.smoothPY * 3, t);

        // Ambient 3D Depth Starfield (emerges smoothly during Phase 3, dissolves in Phase 5)
        const bgFieldAlpha = smoothstep(T_P2_END - 0.15, T_P3_SPREAD, t) * (1 - smoothstep(T_P4_END, T_P5_END - 0.15, t));
        if (bgFieldAlpha > 0.01) {
            const bgElapsed = Math.max(0, t - (T_P2_END - 0.15));
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < state.bgStars.length; i++) {
                const s = state.bgStars[i];
                const px = s.x + s.vx * bgElapsed * 0.45 + state.smoothPX * s.z * 9;
                const py = s.y + s.vy * bgElapsed * 0.45 + state.smoothPY * s.z * 9;
                const tw = 0.65 + 0.35 * Math.sin(t * s.twinkleSpeed + s.twinklePhase);
                const a = bgFieldAlpha * s.alpha * tw;
                if (a <= 0.01) continue;
                ctx.globalAlpha = a;
                const sz = s.size * (0.9 + tw * 0.2);
                ctx.drawImage(state.sprites[s.spriteType], px - sz / 2, py - sz / 2, sz, sz);
            }
            ctx.restore();
        }

        // Main Constellations & Morph Particles (Phase 2 -> 5)
        if (t >= T_P1_END - 0.05) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';

            const dissolveProgress = t >= T_P4_END ? smoothstep(T_P4_END, T_P5_END, t) : 0;
            const settleDampen = 1 - smoothstep(T_P2_END - 0.15, T_P2_END + 0.05, t);

            for (let i = 0; i < state.particles.length; i++) {
                const p = state.particles[i];
                let x = cx;
                let y = cy;
                let sizeScale = 1;
                let alpha = 0;

                if (t < T_P2_END) {
                    if (!p.isPrimarySS) continue;
                    // PHASE 2: Emit from central star -> curve smoothly into SS
                    const localT = clamp01((t - T_P1_END - p.emitDelay) / (T_P2_GATHER - T_P1_END - p.emitDelay * 0.6));
                    const k = easeOutQuart(localT);
                    const arc = Math.sin(localT * Math.PI) * p.curlAmp * 0.65;
                    const midX = p.ejectX + arc * p.curlSign;
                    const midY = p.ejectY - arc * 0.5;

                    // Quadratic Bezier interpolation from center -> eject arc -> SS target
                    const inv = 1 - k;
                    x = inv * inv * cx + 2 * inv * k * midX + k * k * p.ssX;
                    y = inv * inv * cy + 2 * inv * k * midY + k * k * p.ssY;

                    // Organic gentle drift once settled into SS
                    const driftAmt = smoothstep(0.5, 1.0, localT) * settleDampen;
                    x += Math.sin(t * 1.9 + p.twinklePhase) * p.orbitRadius * driftAmt;
                    y += Math.cos(t * 1.6 + p.twinklePhase) * p.orbitRadius * driftAmt;

                    alpha = smoothstep(0, 0.22, localT) * p.brightness;
                    sizeScale = 0.72 + 0.28 * localT;
                } else if (t < T_P3_END) {
                    // PHASE 3: SS expands outward & additional deep stars awake into immersive 3D starfield
                    const fieldT = clamp01((t - T_P2_END) / (T_P3_SPREAD - T_P2_END));
                    const expandK = easeOutQuart(fieldT);
                    const driftTime = Math.max(0, t - T_P2_END);
                    const awakeAlpha = p.isPrimarySS ? 1 : smoothstep(0.05, 0.55, fieldT);

                    x = p.ssX + (p.fieldX - p.ssX) * expandK + p.driftVX * driftTime * 0.35;
                    y = p.ssY + (p.fieldY - p.ssY) * expandK + p.driftVY * driftTime * 0.35;

                    // Gentle parallax & 3D perspective size modulation
                    x += state.smoothPX * p.fieldZ * 8 * expandK;
                    y += state.smoothPY * p.fieldZ * 8 * expandK;

                    sizeScale = 0.85 + p.fieldZ * 0.42 * expandK;
                    alpha = p.brightness * awakeAlpha * (0.7 + 0.3 * Math.min(1, p.fieldZ));
                } else if (t < T_P4_END) {
                    // PHASE 4: Expanding star field converges smoothly into SUSHANTH SAPARE
                    const gatherT = clamp01((t - T_P3_END - p.emitDelay * 0.55) / (T_P4_GATHER - T_P3_END - p.emitDelay * 0.4));
                    const k = easeInOutCubic(gatherT);
                    const continuousDriftT = (T_P3_END - T_P2_END) + (t - T_P3_END) * (1 - k);
                    const startX = p.fieldX + p.driftVX * continuousDriftT * 0.35;
                    const startY = p.fieldY + p.driftVY * continuousDriftT * 0.35;

                    // Flowing curved convergence trajectory
                    const arc = Math.sin(gatherT * Math.PI) * p.curlAmp * 0.85;
                    const midX = (startX + p.nameX) * 0.5 + arc * p.curlSign;
                    const midY = (startY + p.nameY) * 0.5 - arc * 0.55;

                    const inv = 1 - k;
                    x = inv * inv * startX + 2 * inv * k * midX + k * k * p.nameX;
                    y = inv * inv * startY + 2 * inv * k * midY + k * k * p.nameY;

                    // Subtle alive twinkling & breathing shimmer when held cleanly in SUSHANTH SAPARE
                    const holdCalm = smoothstep(0.75, 1.0, gatherT);
                    x += Math.sin(t * 1.7 + p.twinklePhase) * (p.orbitRadius * 0.65) * holdCalm;
                    y += Math.cos(t * 1.4 + p.twinklePhase) * (p.orbitRadius * 0.65) * holdCalm;
                    x += state.smoothPX * (p.fieldZ * (1 - k) * 8 + 2.5 * k);
                    y += state.smoothPY * (p.fieldZ * (1 - k) * 8 + 2.5 * k);

                    sizeScale = (0.85 + p.fieldZ * 0.42) * (1 - k) + 1.0 * k;
                    alpha = p.brightness * (0.86 + 0.14 * holdCalm);
                } else {
                    // PHASE 5: Gently disperse & drift SUSHANTH SAPARE outward across 2.7s as portfolio emerges
                    const dt = t - T_P4_END;
                    const easeD = easeOutQuart(dissolveProgress);
                    x = p.nameX + p.dissolveVX * dt * (0.45 + easeD * 0.55) + Math.sin(t * 1.6 + p.twinklePhase) * 3.5 * easeD;
                    y = p.nameY + p.dissolveVY * dt * (0.45 + easeD * 0.55);
                    alpha = p.brightness * (1 - smoothstep(0.08, 0.94, dissolveProgress));
                    sizeScale = 1 + easeD * 0.28;
                }

                const twinkle = 0.68 + 0.32 * Math.sin(t * p.twinkleSpeed + p.twinklePhase);
                const finalAlpha = clamp01(alpha * twinkle);
                if (finalAlpha <= 0.01) continue;

                const drawSize = p.baseSize * sizeScale * (0.9 + twinkle * 0.18);
                ctx.globalAlpha = finalAlpha;
                ctx.drawImage(
                    state.sprites[p.spriteType],
                    x - drawSize / 2,
                    y - drawSize / 2,
                    drawSize,
                    drawSize
                );
            }

            ctx.restore();
        }
    }

    function renderFrame(now) {
        if (!state.running) return;
        const t = (now - state.startTime) / 1000;
        drawSceneAtTime(t, true);
        if (state.running) {
            state.rafId = requestAnimationFrame(renderFrame);
        }
    }

    // ----------------------------------------------------------------------
    // Lifecycle Controls (Reveal, Skip, Finish, Replay)
    // ----------------------------------------------------------------------
    function triggerRevealPhase() {
        if (state.revealingStarted) return;
        state.revealingStarted = true;

        const root = document.documentElement;
        root.classList.remove('intro-pending', 'intro-active');
        root.classList.add('intro-revealing');

        clearTimeout(state.finishTimer);
        state.finishTimer = setTimeout(finishIntro, 2750);
    }

    function skipIntro() {
        if (!state.running && !document.documentElement.classList.contains('intro-active')) return;
        if (!state.revealingStarted) {
            triggerRevealPhase();
        }
    }

    function finishIntro() {
        if (!state.running && !document.documentElement.classList.contains('intro-revealing') && !document.documentElement.classList.contains('intro-active')) {
            return;
        }
        state.running = false;
        if (state.rafId) {
            cancelAnimationFrame(state.rafId);
            state.rafId = 0;
        }
        clearTimeout(state.finishTimer);
        clearTimeout(state.skipTimer);

        if (state.resizeHandler) window.removeEventListener('resize', state.resizeHandler);
        if (state.pointerHandler) window.removeEventListener('mousemove', state.pointerHandler);
        if (state.keyHandler) window.removeEventListener('keydown', state.keyHandler);

        const overlay = document.getElementById('cinematic-intro');
        if (overlay) overlay.classList.remove('is-skip-ready');

        clearIntroClasses();
        void document.documentElement.offsetHeight;

        try {
            window.dispatchEvent(new Event('scroll'));
            window.dispatchEvent(new CustomEvent('ss:intro-complete'));
        } catch (e) {
            // Ignore CustomEvent issues in restricted environments
        }
    }

    function resizeCanvas() {
        const canvas = document.getElementById('introCanvas');
        if (!canvas) return;
        state.width = window.innerWidth || document.documentElement.clientWidth || 375;
        state.height = window.innerHeight || document.documentElement.clientHeight || 667;
        state.dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.round(state.width * state.dpr);
        canvas.height = Math.round(state.height * state.dpr);

        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
        }
    }

    function startIntro(forceReplay) {
        if (REDUCED_MOTION) {
            clearIntroClasses();
            return;
        }

        const overlay = document.getElementById('cinematic-intro');
        const canvas = document.getElementById('introCanvas');
        const skipBtn = document.getElementById('introSkipBtn');

        if (!overlay || !canvas || !canvas.getContext) {
            clearIntroClasses();
            return;
        }

        if (forceReplay) {
            window.scrollTo(0, 0);
        }

        // Clean any prior loop
        if (state.rafId) cancelAnimationFrame(state.rafId);
        clearTimeout(state.finishTimer);
        clearTimeout(state.skipTimer);

        state.running = true;
        state.revealingStarted = false;
        state.pointerX = 0;
        state.pointerY = 0;
        state.smoothPX = 0;
        state.smoothPY = 0;

        document.documentElement.classList.remove('intro-revealing');
        document.documentElement.classList.add('intro-active');
        overlay.classList.remove('is-skip-ready');

        if (!state.sprites) {
            state.sprites = createStarSprites();
        }

        resizeCanvas();

        // Bind events
        state.resizeHandler = () => {
            if (!state.running) return;
            resizeCanvas();
            buildSceneData();
        };
        window.addEventListener('resize', state.resizeHandler, { passive: true });

        if (HAS_FINE_POINTER) {
            state.pointerHandler = (e) => {
                state.pointerX = (e.clientX / Math.max(state.width, 1) - 0.5) * 2;
                state.pointerY = (e.clientY / Math.max(state.height, 1) - 0.5) * 2;
            };
            window.addEventListener('mousemove', state.pointerHandler, { passive: true });
        }

        state.keyHandler = (e) => {
            if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
                skipIntro();
            }
        };
        window.addEventListener('keydown', state.keyHandler);

        if (skipBtn && !skipBtn.dataset.bound) {
            skipBtn.dataset.bound = '1';
            skipBtn.addEventListener('click', skipIntro);
        }

        // Wait briefly for Bebas Neue font if loading, with safe 450ms ceiling so intro starts promptly
        const fontReady = (document.fonts && document.fonts.ready)
            ? Promise.race([
                document.fonts.load('400 72px "Bebas Neue"').catch(() => {}),
                new Promise((resolve) => setTimeout(resolve, 450))
            ])
            : Promise.resolve();

        fontReady.then(() => {
            if (!state.running) return;
            buildSceneData();
            state.startTime = performance.now();
            state.skipTimer = setTimeout(() => {
                if (state.running && !state.revealingStarted) {
                    overlay.classList.add('is-skip-ready');
                }
            }, 1300);
            state.rafId = requestAnimationFrame(renderFrame);
        }).catch(() => {
            finishIntro();
        });
    }

    // Development / Testing helper API
    window.replayPortfolioIntro = function () {
        startIntro(true);
    };
    window.skipPortfolioIntro = skipIntro;
    window.__renderIntroAt = function (seconds) {
        if (state.rafId) {
            cancelAnimationFrame(state.rafId);
            state.rafId = 0;
        }
        state.running = false;
        if (!state.sprites) state.sprites = createStarSprites();
        if (!state.particles.length) {
            resizeCanvas();
            buildSceneData();
        }
        if (seconds >= T_P4_END) {
            const revealRatio = clamp01((seconds - T_P4_END) / (T_P5_END - T_P4_END));
            const root = document.documentElement;
            root.classList.remove('intro-pending', 'intro-active');
            root.classList.add('intro-revealing');
            const m = document.querySelector('main');
            const nav = document.querySelector('.site-nav-wrap');
            [m, nav].forEach((el) => {
                if (!el) return;
                el.style.transition = 'none';
                el.style.opacity = String(revealRatio.toFixed(2));
                el.style.filter = `blur(${((1 - revealRatio) * 14).toFixed(1)}px)`;
                el.style.transform = `scale(${(1 + (1 - revealRatio) * 0.022).toFixed(4)})`;
            });
        }
        drawSceneAtTime(seconds, false);
    };

    // ----------------------------------------------------------------------
    // Boot
    // ----------------------------------------------------------------------
    function boot() {
        if (shouldAutoPlay()) {
            startIntro(false);
        } else {
            clearIntroClasses();
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
