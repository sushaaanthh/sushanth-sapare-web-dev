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
    const T_P1_END = 1.65;      // Single luminous 8-point star fades in, shimmers & pulses
    const T_P2_GATHER = 2.90;   // Particles gather into SS
    const T_P2_END = 3.85;      // Brief hold on SS
    const T_P3_SPREAD = 5.00;   // Dispersal into 3D expanding star field
    const T_P3_END = 5.50;      // Transition curvature begins gathering toward name
    const T_P4_GATHER = 6.80;   // Particles assemble into SUSHANTH SAPARE
    const T_P4_END = 7.55;      // Brief hold on completed SUSHANTH SAPARE before travel
    const T_P5_LAND = 9.05;     // Particles finish moving/scaling into exact DOM .hero-title
    const T_P5_HANDOVER = 9.85; // Star particles solidify into real HTML hero heading
    const T_P5_END = 10.05;     // Clean handoff complete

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
        targetsHero: [],
        sprites: null,
        pointerX: 0,
        pointerY: 0,
        smoothPX: 0,
        smoothPY: 0,
        revealingStarted: false,
        handoverStarted: false,
        handoverTimer: 0,
        finishTimer: 0,
        skipTimer: 0,
        resizeHandler: null,
        pointerHandler: null,
        keyHandler: null
    };

    function clearIntroClasses() {
        const root = document.documentElement;
        root.classList.remove('intro-pending', 'intro-active', 'intro-revealing', 'intro-handover');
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
    // Returns points tagged with `lineIdx` (0 = line 1, 1 = line 2)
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

        const lineAdvance = fontSize * 1.02;
        const startY = h / 2 - ((lines.length - 1) * lineAdvance) / 2;

        // First draw all lines together to compute true global centering offset
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#FFFFFF';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.font = `400 ${fontSize}px ${fontFamily}`;

        const charPositions = [];
        lines.forEach((line, idx) => {
            const chars = Array.from(line);
            const tracking = fontSize * letterSpacingRatio;
            const charWidths = chars.map((ch) => ctx.measureText(ch).width);
            const totalW = charWidths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * tracking;
            let cursorX = (w - totalW) / 2;
            const cy = startY + idx * lineAdvance;

            chars.forEach((ch, cIdx) => {
                ctx.fillText(ch, cursorX, cy);
                charPositions.push({ lineIdx: idx, ch, x: cursorX, y: cy });
                cursorX += charWidths[cIdx] + tracking;
            });
        });

        const fullImg = ctx.getImageData(0, 0, w, h).data;
        const step = w < 640 ? 2 : 3;
        let minX = w, maxX = 0, minY = h, maxY = 0;
        for (let y = 1; y < h - 1; y += step) {
            const row = y * w;
            for (let x = 1; x < w - 1; x += step) {
                if (fullImg[(row + x) * 4 + 3] > 110) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }
        const cxOffset = state.width / 2 - (minX + maxX) / 2;
        const cyOffset = state.height / 2 - (minY + maxY) / 2;

        // Sample per line so Line 1 ("SUSHANTH") and Line 2 ("SAPARE") map cleanly 1:1 to DOM lines
        const perLineCount = lines.map((l) => Math.max(1, Math.round(desiredCount * (l.length / Math.max(1, lines.join('').length)))));
        const allSelected = [];

        lines.forEach((line, idx) => {
            ctx.clearRect(0, 0, w, h);
            charPositions.filter((c) => c.lineIdx === idx).forEach((c) => {
                ctx.fillText(c.ch, c.x, c.y);
            });
            const data = ctx.getImageData(0, 0, w, h).data;
            const edgePts = [];
            const fillPts = [];
            for (let y = 1; y < h - 1; y += step) {
                const row = y * w;
                for (let x = 1; x < w - 1; x += step) {
                    if (data[(row + x) * 4 + 3] > 110) {
                        const leftA = data[(row + x - step) * 4 + 3];
                        const rightA = data[(row + x + step) * 4 + 3];
                        const upA = data[((y - step) * w + x) * 4 + 3];
                        const downA = data[((y + step) * w + x) * 4 + 3];
                        const isEdge = leftA < 90 || rightA < 90 || upA < 90 || downA < 90;
                        const jx = (Math.random() - 0.5) * step * 0.72;
                        const jy = (Math.random() - 0.5) * step * 0.72;
                        const pt = { x: x + cxOffset + jx, y: y + cyOffset + jy, isEdge, lineIdx: idx };
                        if (isEdge) edgePts.push(pt);
                        else fillPts.push(pt);
                    }
                }
            }
            shuffle(edgePts);
            shuffle(fillPts);
            const countNeeded = perLineCount[idx];
            const targetEdge = Math.min(edgePts.length, Math.round(countNeeded * 0.58));
            for (let i = 0; i < targetEdge; i++) allSelected.push(edgePts[i]);
            const pool = fillPts.concat(edgePts.slice(targetEdge));
            for (let i = 0; i < countNeeded - targetEdge; i++) {
                const src = pool[i % Math.max(1, pool.length)];
                if (!src) break;
                const wj = i >= pool.length ? (Math.random() - 0.5) * 2.0 : 0;
                allSelected.push({ x: src.x + wj, y: src.y + wj, isEdge: src.isEdge, lineIdx: idx });
            }
        });

        return allSelected;
    }

    // ----------------------------------------------------------------------
    // Live DOM Measurement + Exact Character-Box Sampling of .hero-title
    // Ensures pixel-accurate landing on desktop, tablet, and mobile
    // ----------------------------------------------------------------------
    function measureSingleGlyphMask(ch, fontSpec) {
        const fontSizePx = parseFloat(fontSpec.fontSize) || 72;
        const size = Math.ceil(fontSizePx * 1.5);
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const g = c.getContext('2d', { willReadFrequently: true });
        if (!g) return null;

        g.fillStyle = '#FFFFFF';
        g.font = fontSpec.font;
        g.textBaseline = 'alphabetic';
        g.textAlign = 'left';
        const metrics = g.measureText('H');
        const fontAscent = metrics.fontBoundingBoxAscent || fontSizePx * 0.72;
        const fontDescent = metrics.fontBoundingBoxDescent || fontSizePx * 0.28;
        const baselineY = size * 0.78;
        g.fillText(ch, size * 0.1, baselineY);

        const data = g.getImageData(0, 0, size, size).data;
        let minX = size, maxX = 0, minY = size, maxY = 0;
        for (let y = 0; y < size; y++) {
            const row = y * size;
            for (let x = 0; x < size; x++) {
                if (data[(row + x) * 4 + 3] > 90) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }
        if (maxX <= minX || maxY <= minY) return null;

        const step = size < 90 ? 2 : 3;
        const edgePts = [];
        const fillPts = [];
        for (let y = minY; y <= maxY; y += step) {
            const row = y * size;
            for (let x = minX; x <= maxX; x += step) {
                if (data[(row + x) * 4 + 3] > 110) {
                    const leftA = x - step >= 0 ? data[(row + x - step) * 4 + 3] : 0;
                    const rightA = x + step < size ? data[(row + x + step) * 4 + 3] : 0;
                    const upA = y - step >= 0 ? data[((y - step) * size + x) * 4 + 3] : 0;
                    const downA = y + step < size ? data[((y + step) * size + x) * 4 + 3] : 0;
                    const isEdge = leftA < 90 || rightA < 90 || upA < 90 || downA < 90;
                    const relX = x - minX;
                    const relBaselineY = y - baselineY;
                    const pt = { relX, relBaselineY, isEdge };
                    if (isEdge) edgePts.push(pt);
                    else fillPts.push(pt);
                }
            }
        }
        return {
            inkW: maxX - minX,
            fontAscent,
            fontDescent,
            edgePts,
            fillPts
        };
    }

    function sampleHeroDOMTargets(desiredByLine) {
        const lineEls = [
            document.querySelector('.hero-line-1'),
            document.querySelector('.hero-line-2')
        ];
        if (!lineEls[0] || !lineEls[1]) return null;

        const glyphCache = {};
        const resultByLine = [[], []];

        lineEls.forEach((el, lineIdx) => {
            const cs = window.getComputedStyle(el);
            const maskEl = el.parentElement;
            const maskRect = maskEl ? maskEl.getBoundingClientRect() : el.getBoundingClientRect();
            const maskCs = maskEl ? window.getComputedStyle(maskEl) : null;
            const padTop = maskCs ? parseFloat(maskCs.paddingTop) || 0 : 0;
            const padBottom = maskCs ? parseFloat(maskCs.paddingBottom) || 0 : 0;
            const restingTop = maskRect.top + padTop;
            const restingBottom = maskRect.bottom - padBottom;
            const restingCenterY = (restingTop + restingBottom) / 2;

            const fontSpec = {
                fontSize: cs.fontSize,
                font: `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
            };
            const letterSpacing = parseFloat(cs.letterSpacing) || 0;
            const textNode = el.firstChild;
            const text = el.textContent.trim();

            // Measure each character's exact rendered DOM horizontal box via Range (invariant to vertical animation)
            const charBoxes = [];
            if (textNode && textNode.nodeType === 3) {
                const range = document.createRange();
                for (let i = 0; i < text.length; i++) {
                    range.setStart(textNode, i);
                    range.setEnd(textNode, i + 1);
                    const r = range.getBoundingClientRect();
                    charBoxes.push({ ch: text[i], rect: r });
                }
            }

            if (!charBoxes.length) return;

            const lineTotalNeed = desiredByLine[lineIdx];
            const perChar = Math.max(1, Math.round(lineTotalNeed / charBoxes.length));

            charBoxes.forEach((box) => {
                if (!glyphCache[box.ch]) {
                    glyphCache[box.ch] = measureSingleGlyphMask(box.ch, fontSpec);
                }
                const g = glyphCache[box.ch];
                if (!g) return;

                // Map offscreen glyph rectangle directly onto DOM Range + exact CSS font baseline
                const charAdvanceW = Math.max(1, box.rect.width - letterSpacing);
                const scaleX = charAdvanceW / Math.max(1, g.inkW);
                const scaleY = scaleX;

                // True CSS line-box baseline Y: midpoint + (fontAscent - fontDescent) / 2
                const domBaselineY = restingCenterY + ((g.fontAscent - g.fontDescent) / 2) * scaleY;
                const targetLeft = box.rect.left;

                const edgeCopy = g.edgePts.slice();
                const fillCopy = g.fillPts.slice();
                shuffle(edgeCopy);
                shuffle(fillCopy);

                const edgeCount = Math.min(edgeCopy.length, Math.round(perChar * 0.60));
                const combined = edgeCopy.slice(0, edgeCount);
                const restPool = fillCopy.concat(edgeCopy.slice(edgeCount));
                for (let i = 0; i < perChar - edgeCount; i++) {
                    const src = restPool[i % Math.max(1, restPool.length)];
                    if (!src) break;
                    combined.push(src);
                }

                combined.forEach((pt) => {
                    const jitter = (Math.random() - 0.5) * 1.4;
                    resultByLine[lineIdx].push({
                        x: targetLeft + pt.relX * scaleX + jitter,
                        y: domBaselineY + pt.relBaselineY * scaleY + jitter,
                        isEdge: pt.isEdge,
                        lineIdx
                    });
                });
            });
        });

        if (!resultByLine[0].length || !resultByLine[1].length) return null;
        return resultByLine;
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

        // Sort Phase 4 targets separately by lineIdx and left-to-right so each line morphs cleanly 1:1 to DOM hero line
        const nameLine0 = nameTargets.filter((pt) => pt.lineIdx === 0).sort((a, b) => a.x - b.x || a.y - b.y);
        const nameLine1 = nameTargets.filter((pt) => pt.lineIdx === 1).sort((a, b) => a.x - b.x || a.y - b.y);
        const orderedName = nameLine0.concat(nameLine1);

        // Measure exact DOM .hero-line-1 & .hero-line-2 character positions for seamless Phase 5 landing
        const heroByLine = sampleHeroDOMTargets([Math.max(1, nameLine0.length), Math.max(1, nameLine1.length)]);
        let orderedHero = orderedName;
        if (heroByLine) {
            heroByLine[0].sort((a, b) => a.x - b.x || a.y - b.y);
            heroByLine[1].sort((a, b) => a.x - b.x || a.y - b.y);
            orderedHero = [];
            for (let i = 0; i < nameLine0.length; i++) {
                orderedHero.push(heroByLine[0][i % heroByLine[0].length]);
            }
            for (let i = 0; i < nameLine1.length; i++) {
                orderedHero.push(heroByLine[1][i % heroByLine[1].length]);
            }
        }

        state.targetsSS = ssTargets;
        state.targetsName = orderedName;
        state.targetsHero = orderedHero;

        const maxRadius = Math.hypot(w, h) * 0.62;
        const particles = [];

        for (let i = 0; i < orderedName.length; i++) {
            const isPrimarySS = i < ssCount;
            const tSS = ssTargets[i % Math.max(1, ssTargets.length)] || { x: cx, y: cy, isEdge: true };
            const tName = orderedName[i] || { x: cx, y: cy, isEdge: true };
            const tHero = orderedHero[i] || tName;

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
                heroX: tHero.x,
                heroY: tHero.y,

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

        // Backdrop fades black -> transparent as particles start morphing toward hero heading
        ctx.clearRect(0, 0, w, h);
        const phase5BgFade = t >= T_P4_END
            ? 1 - smoothstep(T_P4_END + 0.15, T_P5_LAND - 0.10, t)
            : 1;
        if (phase5BgFade > 0.005) {
            ctx.globalCompositeOperation = 'source-over';
            ctx.globalAlpha = phase5BgFade;
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, w, h);
            ctx.globalAlpha = 1;
        }

        // Trigger Phase 5 surroundings reveal at T_P4_END and heading handover right as particles land
        if (triggerDOMEffects && t >= T_P4_END && !state.revealingStarted) {
            triggerRevealPhase();
        }

        if (triggerDOMEffects && t >= T_P5_LAND && !state.handoverStarted) {
            triggerHandoverPhase();
        }

        if (triggerDOMEffects && t >= T_P5_END) {
            finishIntro();
            return;
        }

        // Phase 1 Hero Star
        drawHeroStar(ctx, cx + state.smoothPX * 3, cy + state.smoothPY * 3, t);

        // Ambient 3D Depth Starfield (emerges during Phase 3, clears cleanly before handover)
        const bgFieldAlpha = smoothstep(T_P2_END - 0.15, T_P3_SPREAD, t) * (1 - smoothstep(T_P4_END, T_P5_LAND - 0.25, t));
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
                    // PHASE 5: Particle SUSHANTH SAPARE physically travels, scales, and morphs
                    // directly into the exact rendered DOM .hero-title coordinates, then melts into it
                    const morphT = clamp01((t - T_P4_END) / (T_P5_LAND - T_P4_END));
                    const k = easeInOutCubic(morphT);

                    x = p.nameX + (p.heroX - p.nameX) * k;
                    y = p.nameY + (p.heroY - p.nameY) * k;

                    // Dampen star drift & parallax smoothly to zero as particles lock onto hero glyphs
                    const settle = 1 - k;
                    x += Math.sin(t * 1.7 + p.twinklePhase) * (p.orbitRadius * 0.6) * settle;
                    y += Math.cos(t * 1.4 + p.twinklePhase) * (p.orbitRadius * 0.6) * settle;
                    x += state.smoothPX * 2.5 * settle;
                    y += state.smoothPY * 2.5 * settle;

                    const handoverFade = t >= T_P5_LAND
                        ? 1 - smoothstep(T_P5_LAND, T_P5_HANDOVER, t)
                        : 1;
                    alpha = p.brightness * handoverFade;
                    sizeScale = (1.0 * (1 - k) + 0.85 * k) * (0.45 + 0.55 * handoverFade);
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

        // Fallback finish ceiling in case frame loop stalls
        clearTimeout(state.finishTimer);
        state.finishTimer = setTimeout(finishIntro, 3200);
    }

    function triggerHandoverPhase() {
        if (state.handoverStarted) return;
        state.handoverStarted = true;

        const root = document.documentElement;
        root.classList.remove('intro-pending', 'intro-active');
        root.classList.add('intro-revealing', 'intro-handover');

        clearTimeout(state.finishTimer);
        state.finishTimer = setTimeout(finishIntro, 1100);
    }

    function skipIntro() {
        const root = document.documentElement;
        if (!state.running && !root.classList.contains('intro-active') && !root.classList.contains('intro-revealing')) return;
        triggerRevealPhase();
        triggerHandoverPhase();
        clearTimeout(state.finishTimer);
        state.finishTimer = setTimeout(finishIntro, 820);
    }

    function finishIntro() {
        const root = document.documentElement;
        if (!state.running && !root.classList.contains('intro-revealing') && !root.classList.contains('intro-active') && !root.classList.contains('intro-handover')) {
            return;
        }
        state.running = false;
        if (state.rafId) {
            cancelAnimationFrame(state.rafId);
            state.rafId = 0;
        }
        clearTimeout(state.handoverTimer);
        clearTimeout(state.finishTimer);
        clearTimeout(state.skipTimer);

        if (state.resizeHandler) window.removeEventListener('resize', state.resizeHandler);
        if (state.pointerHandler) window.removeEventListener('mousemove', state.pointerHandler);
        if (state.keyHandler) window.removeEventListener('keydown', state.keyHandler);

        const overlay = document.getElementById('cinematic-intro');
        if (overlay) overlay.classList.remove('is-skip-ready');

        clearIntroClasses();
        root.classList.add('intro-complete');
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
        clearTimeout(state.handoverTimer);
        clearTimeout(state.finishTimer);
        clearTimeout(state.skipTimer);

        window.scrollTo(0, 0);

        state.running = true;
        state.revealingStarted = false;
        state.handoverStarted = false;
        state.pointerX = 0;
        state.pointerY = 0;
        state.smoothPX = 0;
        state.smoothPY = 0;

        document.documentElement.classList.remove('intro-revealing', 'intro-handover', 'intro-complete');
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

        // Do not rasterise particle text until the real display font is ready.
        // The previous 450ms race allowed first-visit/slow-network loads to use a
        // fallback font, permanently baking the wrong glyph shapes into particles.
        const DISPLAY_FONT = 'Bebas Neue';
        const DISPLAY_FONT_SPEC = '400 72px "Bebas Neue"';
        const FONT_LOAD_TIMEOUT_MS = 8000;

        function waitForDisplayFont() {
            if (!document.fonts || typeof document.fonts.load !== 'function') {
                return Promise.reject(new Error('Font Loading API is unavailable'));
            }

            const fontStylesheet = Array.from(document.querySelectorAll('link[rel="stylesheet"], link[as="style"]'))
                .find((link) => /fonts\\.googleapis\\.com\\/css2?\\?.*family=.*Bebas/i.test(link.href));

            const stylesheetReady = fontStylesheet
                ? new Promise((resolve, reject) => {
                    if (fontStylesheet.sheet) {
                        resolve();
                        return;
                    }
                    const onLoad = () => {
                        cleanup();
                        resolve();
                    };
                    const onError = () => {
                        cleanup();
                        reject(new Error('Display font stylesheet failed to load'));
                    };
                    const cleanup = () => {
                        fontStylesheet.removeEventListener('load', onLoad);
                        fontStylesheet.removeEventListener('error', onError);
                    };
                    fontStylesheet.addEventListener('load', onLoad, { once: true });
                    fontStylesheet.addEventListener('error', onError, { once: true });
                })
                : Promise.resolve();

            const fontReady = stylesheetReady.then(() => document.fonts.load(DISPLAY_FONT_SPEC, 'SUSHANTH SAPARE SS'))
                .then((loadedFaces) => {
                    const isLoaded = loadedFaces.some((face) => face.family.replace(/["']/g, '').trim() === DISPLAY_FONT)
                        || document.fonts.check(DISPLAY_FONT_SPEC, 'SUSHANTH SAPARE SS');

                    if (!isLoaded) {
                        throw new Error('Bebas Neue did not become available for particle rasterisation');
                    }

                    return document.fonts.ready;
                }).then(() => {
                    if (!document.fonts.check(DISPLAY_FONT_SPEC, 'SUSHANTH SAPARE SS')) {
                        throw new Error('Bebas Neue failed its final font readiness check');
                    }
                });

            return Promise.race([
                fontReady,
                new Promise((_, reject) => {
                    setTimeout(() => reject(new Error('Timed out loading Bebas Neue')), FONT_LOAD_TIMEOUT_MS);
                })
            ]);
        }

        waitForDisplayFont().then(() => {
            if (!state.running) return;

            // Force a fresh canvas font selection after the face has loaded.
            // All SS/name target masks are generated only below this point.
            const fontProbe = document.createElement('canvas').getContext('2d');
            if (!fontProbe) throw new Error('Canvas text measurement is unavailable');
            fontProbe.font = DISPLAY_FONT_SPEC;
            if (!document.fonts.check(DISPLAY_FONT_SPEC, 'SUSHANTH SAPARE SS')) {
                throw new Error('Display font became unavailable before particle generation');
            }

            buildSceneData();
            state.startTime = performance.now();
            state.skipTimer = setTimeout(() => {
                if (state.running && !state.revealingStarted) {
                    overlay.classList.add('is-skip-ready');
                }
            }, 1300);
            state.rafId = requestAnimationFrame(renderFrame);
        }).catch((error) => {
            console.warn('[Portfolio intro] Display font unavailable; skipping particle intro safely.', error);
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
        const root = document.documentElement;
        if (seconds >= T_P4_END) {
            const revealRatio = clamp01((seconds - T_P4_END) / (T_P5_LAND - T_P4_END));
            root.classList.remove('intro-pending', 'intro-active');
            root.classList.add('intro-revealing');
            const bgSelectors = '.site-nav-wrap, .hero-bg-circles, .hero-pre-header, .hero-footer-row, .section, .site-footer';
            document.querySelectorAll(bgSelectors).forEach((el) => {
                el.style.transition = 'none';
                el.style.opacity = el.classList.contains('hero-bg-circles')
                    ? String((revealRatio * 0.22).toFixed(3))
                    : String(revealRatio.toFixed(2));
                el.style.filter = `blur(${((1 - revealRatio) * 10).toFixed(1)}px)`;
            });
            const heroTitle = document.querySelector('.hero-title');
            if (heroTitle) {
                heroTitle.style.transition = 'none';
                if (seconds >= T_P5_LAND) {
                    root.classList.add('intro-handover');
                    const handoverRatio = smoothstep(T_P5_LAND, T_P5_HANDOVER, seconds);
                    heroTitle.style.opacity = String(handoverRatio.toFixed(2));
                } else {
                    root.classList.remove('intro-handover');
                    heroTitle.style.opacity = '0';
                }
            }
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
