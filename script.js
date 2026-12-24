/* ==========================================================================
   IMMERSIVE EDITORIAL INTERACTIONS — SUSHANTH SAPARE
   Vanilla JS | Passive Listeners | rAF Scheduled | Reduced-Motion Aware
   ========================================================================== */

(function () {
    'use strict';

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    // ----------------------------------------------------------------------
    // Global Smooth Scroll Helper (Preserved API)
    // ----------------------------------------------------------------------
    window.scrollToTop = function () {
        window.scrollTo({
            top: 0,
            behavior: prefersReducedMotion ? 'auto' : 'smooth'
        });
    };

    // ----------------------------------------------------------------------
    // DOM Ready Initialization
    // ----------------------------------------------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        initHeroEntrance();
        initThemeToggle();
        initNavigation();
        initEditorialReveals();
        initScrollDynamics();
        initPointerSystems();
    });

    // ----------------------------------------------------------------------
    // 1. Hero Entrance Choreography
    // ----------------------------------------------------------------------
    function initHeroEntrance() {
        if (prefersReducedMotion) {
            document.body.classList.add('hero-ready');
            return;
        }
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                document.body.classList.add('hero-ready');
            });
        });
    }

    // ----------------------------------------------------------------------
    // 2. Theme Toggle & Persistence
    // ----------------------------------------------------------------------
    function initThemeToggle() {
        const themeToggle = document.getElementById('themeToggle');
        const themeIcon = document.getElementById('themeIcon');

        function updateThemeIcon() {
            const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
            if (themeIcon) {
                themeIcon.innerHTML = isDark
                    ? '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />'
                    : '<circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" />';
            }
            if (themeToggle) {
                themeToggle.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
            }
            const themeMeta = document.querySelector('meta[name="theme-color"]');
            if (themeMeta) {
                themeMeta.setAttribute('content', isDark ? '#080808' : '#F4F3F0');
            }
        }

        if (themeToggle) {
            themeToggle.addEventListener('click', () => {
                const isDark = document.documentElement.getAttribute('data-theme') !== 'light';
                const nextTheme = isDark ? 'light' : 'dark';
                document.documentElement.classList.add('theme-switching');
                document.documentElement.setAttribute('data-theme', nextTheme);
                void document.documentElement.offsetHeight;
                requestAnimationFrame(() => {
                    document.documentElement.classList.remove('theme-switching');
                });
                try {
                    localStorage.setItem('theme', nextTheme);
                } catch (e) {
                    // Ignore storage restrictions
                }
                updateThemeIcon();
            });
            updateThemeIcon();
        }
    }

    // ----------------------------------------------------------------------
    // 3. Navigation, Mobile Drawer, Smooth Anchor Scroll & Back-to-Top
    // ----------------------------------------------------------------------
    function initNavigation() {
        const mobileToggle = document.getElementById('mobileMenuToggle');
        const mobileDrawer = document.getElementById('mobileDrawer');
        const backToTopBtn = document.getElementById('backToTopBtn');

        function setMobileMenu(open) {
            if (!mobileToggle || !mobileDrawer) return;
            mobileToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            mobileToggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
            mobileDrawer.setAttribute('aria-hidden', open ? 'false' : 'true');
            mobileDrawer.classList.toggle('is-open', open);
        }

        if (mobileToggle && mobileDrawer) {
            mobileToggle.addEventListener('click', () => {
                const isOpen = mobileToggle.getAttribute('aria-expanded') === 'true';
                setMobileMenu(!isOpen);
            });

            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && mobileDrawer.classList.contains('is-open')) {
                    setMobileMenu(false);
                    mobileToggle.focus();
                }
            });

            document.addEventListener('click', (e) => {
                if (
                    mobileDrawer.classList.contains('is-open') &&
                    !mobileDrawer.contains(e.target) &&
                    !mobileToggle.contains(e.target)
                ) {
                    setMobileMenu(false);
                }
            });
        }

        // Smooth internal hash anchor scrolling
        document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
            anchor.addEventListener('click', function (e) {
                const targetId = this.getAttribute('href');
                if (!targetId || targetId === '#') return;
                const targetEl = document.querySelector(targetId);
                if (!targetEl) return;

                e.preventDefault();
                setMobileMenu(false);

                const navOffset = 88;
                const top = targetEl.getBoundingClientRect().top + window.pageYOffset - navOffset;
                window.scrollTo({
                    top: Math.max(0, top),
                    behavior: prefersReducedMotion ? 'auto' : 'smooth'
                });
            });
        });

        if (backToTopBtn) {
            backToTopBtn.addEventListener('click', window.scrollToTop);
        }
    }

    // ----------------------------------------------------------------------
    // 4. IntersectionObserver Editorial Reveals (with Scroll Fallback)
    // ----------------------------------------------------------------------
    function revealVisibleElements() {
        const pending = document.querySelectorAll('.editorial-reveal:not(.is-visible)');
        if (!pending.length) return;
        const thresholdY = window.innerHeight + 140;
        pending.forEach((el) => {
            const rect = el.getBoundingClientRect();
            if (rect.top <= thresholdY) {
                el.classList.add('is-visible');
            }
        });
    }

    function initEditorialReveals() {
        const revealEls = document.querySelectorAll('.editorial-reveal');
        if (!revealEls.length) return;

        if (prefersReducedMotion || !('IntersectionObserver' in window)) {
            revealEls.forEach((el) => el.classList.add('is-visible'));
            return;
        }

        // Reveal anything already in or above the viewport before arming hidden state
        revealVisibleElements();
        document.documentElement.classList.add('reveal-armed');

        const observer = new IntersectionObserver(
            (entries, obs) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('is-visible');
                        obs.unobserve(entry.target);
                    }
                });
            },
            {
                threshold: 0.01,
                rootMargin: '80px 0px 80px 0px'
            }
        );

        revealEls.forEach((el) => {
            if (!el.classList.contains('is-visible')) {
                observer.observe(el);
            }
        });
        window.addEventListener('hashchange', () => setTimeout(revealVisibleElements, 50));
        window.addEventListener('load', revealVisibleElements);
        window.addEventListener('pageshow', revealVisibleElements);
        window.addEventListener('touchmove', revealVisibleElements, { passive: true });
        window.addEventListener('resize', revealVisibleElements, { passive: true });
        setTimeout(revealVisibleElements, 200);
        setTimeout(revealVisibleElements, 1200);
    }

    // ----------------------------------------------------------------------
    // 5. Scroll Progress, Navbar Compacting, Scroll Spy & Timeline Progress
    // ----------------------------------------------------------------------
    function initScrollDynamics() {
        const siteNav = document.getElementById('siteNav');
        const scrollProgress = document.getElementById('scrollProgress');
        const expTimeline = document.getElementById('expTimeline');
        const expTrackFill = document.getElementById('expTrackFill');
        const heroCircles = document.getElementById('heroCircles');
        const spyTargets = document.querySelectorAll('#about, main section[id]');
        const navItems = document.querySelectorAll('.nav-links a[data-section]');

        let scrollTicking = false;

        function updateOnScroll() {
            const scrollY = window.pageYOffset || document.documentElement.scrollTop;
            const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;

            revealVisibleElements();

            // Scroll progress bar
            if (scrollProgress) {
                const progress = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;
                scrollProgress.style.transform = `scaleX(${progress})`;
            }

            // Navbar scrolled state
            if (siteNav) {
                siteNav.classList.toggle('is-scrolled', scrollY > 36);
            }

            // Scroll Spy for active section
            if (spyTargets.length && navItems.length) {
                let currentId = '';
                const spyOffset = 180;
                spyTargets.forEach((sec) => {
                    if (scrollY >= sec.offsetTop - spyOffset) {
                        currentId = sec.getAttribute('id') || '';
                    }
                });

                // Ensure last section activates at bottom of page
                if (docHeight > 0 && scrollY >= docHeight - 24) {
                    const lastSec = spyTargets[spyTargets.length - 1];
                    if (lastSec) currentId = lastSec.getAttribute('id') || currentId;
                }

                navItems.forEach((link) => {
                    const matches = link.getAttribute('data-section') === currentId;
                    link.classList.toggle('active', matches);
                });
            }

            // Progressive Timeline Fill
            if (expTimeline && expTrackFill) {
                const rect = expTimeline.getBoundingClientRect();
                const viewH = window.innerHeight;
                const start = viewH * 0.78;
                const end = viewH * 0.25;
                const totalTravel = rect.height + (start - end);
                const passed = start - rect.top;
                const ratio = totalTravel > 0 ? Math.min(1, Math.max(0, passed / totalTravel)) : 0;
                expTrackFill.style.transform = `scaleY(${ratio})`;
            }

            // Subtle scroll parallax on hero circles
            if (heroCircles && !prefersReducedMotion && scrollY < window.innerHeight * 1.2) {
                const offset = scrollY * 0.14;
                heroCircles.style.setProperty('--circles-sy', `${offset}px`);
            }

            scrollTicking = false;
        }

        window.addEventListener(
            'scroll',
            () => {
                if (!scrollTicking) {
                    scrollTicking = true;
                    requestAnimationFrame(updateOnScroll);
                }
            },
            { passive: true }
        );

        updateOnScroll();
    }

    // ----------------------------------------------------------------------
    // 6. Desktop Pointer Systems: Cursor, Spotlight, Parallax & Magnetics
    // ----------------------------------------------------------------------
    function initPointerSystems() {
        if (!hasFinePointer) return;

        document.body.classList.add('has-pointer');

        const cursorInner = document.getElementById('cursorInner');
        const cursorOuter = document.getElementById('cursorOuter');
        const cursorSpotlight = document.getElementById('cursorSpotlight');
        const heroCircles = document.getElementById('heroCircles');
        const circleLayers = heroCircles ? heroCircles.querySelectorAll('.circle-layer[data-depth]') : [];

        let mouseX = -200;
        let mouseY = -200;
        let outerX = -200;
        let outerY = -200;
        let innerScale = 1;
        let outerScale = 1;
        let targetInnerScale = 1;
        let targetOuterScale = 1;
        let isVisible = false;
        let rafRunning = false;

        if (cursorInner && cursorOuter && !prefersReducedMotion) {
            document.body.classList.add('custom-cursor-active');
        }

        function setSpotlight(x, y) {
            if (!cursorSpotlight) return;
            document.documentElement.style.setProperty('--mouse-x', `${x}px`);
            document.documentElement.style.setProperty('--mouse-y', `${y}px`);
        }

        function renderLoop() {
            setSpotlight(mouseX, mouseY);

            if (cursorInner && cursorOuter && !prefersReducedMotion) {
                innerScale += (targetInnerScale - innerScale) * 0.22;
                outerScale += (targetOuterScale - outerScale) * 0.20;

                outerX += (mouseX - outerX) * 0.16;
                outerY += (mouseY - outerY) * 0.16;

                cursorInner.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0) translate(-50%, -50%) scale(${innerScale})`;
                cursorOuter.style.transform = `translate3d(${outerX}px, ${outerY}px, 0) translate(-50%, -50%) scale(${outerScale})`;
            }

            if (circleLayers.length && !prefersReducedMotion && isVisible) {
                const nx = (mouseX / window.innerWidth - 0.5) * 2;
                const ny = (mouseY / window.innerHeight - 0.5) * 2;
                circleLayers.forEach((layer) => {
                    const depth = parseFloat(layer.getAttribute('data-depth') || '0.04');
                    const tx = nx * depth * 180;
                    const ty = ny * depth * 180;
                    layer.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
                });
            }

            if (isVisible) {
                requestAnimationFrame(renderLoop);
            } else {
                rafRunning = false;
            }
        }

        window.addEventListener(
            'mousemove',
            (e) => {
                mouseX = e.clientX;
                mouseY = e.clientY;

                if (!isVisible) {
                    isVisible = true;
                    outerX = mouseX;
                    outerY = mouseY;
                    if (cursorInner && !prefersReducedMotion) cursorInner.style.opacity = '1';
                    if (cursorOuter && !prefersReducedMotion) cursorOuter.style.opacity = '1';
                }

                if (!rafRunning) {
                    rafRunning = true;
                    requestAnimationFrame(renderLoop);
                }
            },
            { passive: true }
        );

        document.addEventListener('mouseleave', () => {
            isVisible = false;
            if (cursorInner) cursorInner.style.opacity = '0';
            if (cursorOuter) cursorOuter.style.opacity = '0';
        });

        document.addEventListener('mouseenter', (e) => {
            if (e.clientX || e.clientY) {
                mouseX = e.clientX;
                mouseY = e.clientY;
                outerX = mouseX;
                outerY = mouseY;
            }
            isVisible = true;
            if (cursorInner && !prefersReducedMotion) cursorInner.style.opacity = '1';
            if (cursorOuter && !prefersReducedMotion) cursorOuter.style.opacity = '1';
            if (!rafRunning) {
                rafRunning = true;
                requestAnimationFrame(renderLoop);
            }
        });

        if (prefersReducedMotion) return;

        // Dual circular cursor states via delegation (dot + circular ring only)
        const hoverSelector = 'a, button, .skill-list li, .theme-toggle, .mobile-menu-toggle';
        const subtleExpandSelector = '.nav-avatar-frame, .project-card';

        function updateCursorContext(target) {
            if (!cursorInner || !cursorOuter) return;
            cursorOuter.classList.remove('is-hover', 'is-image');
            cursorInner.classList.remove('is-hover', 'is-image');

            if (!target || !target.closest) return;

            if (target.closest(hoverSelector)) {
                cursorOuter.classList.add('is-hover');
                cursorInner.classList.add('is-hover');
            } else if (target.closest(subtleExpandSelector)) {
                cursorOuter.classList.add('is-image');
                cursorInner.classList.add('is-image');
            }
        }

        document.addEventListener('mouseover', (e) => updateCursorContext(e.target), { passive: true });
        document.addEventListener('mouseout', (e) => updateCursorContext(e.relatedTarget), { passive: true });

        window.addEventListener(
            'mousedown',
            () => {
                targetInnerScale = 0.82;
                targetOuterScale = 0.88;
            },
            { passive: true }
        );

        window.addEventListener(
            'mouseup',
            () => {
                targetInnerScale = 1;
                targetOuterScale = 1;
            },
            { passive: true }
        );

        // Subtle pointer-reactive chromatic light offset on hero name & "MEANINGFUL."
        document.querySelectorAll('.hero-title, .contact-headline-outline').forEach((el) => {
            el.addEventListener(
                'mousemove',
                (e) => {
                    const rect = el.getBoundingClientRect();
                    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
                    const ny = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
                    const clampedX = Math.max(-1.2, Math.min(1.2, nx * 1.1));
                    const clampedY = Math.max(-0.8, Math.min(0.8, ny * 0.7));
                    el.style.setProperty('--hero-dx', `${clampedX.toFixed(2)}px`);
                    el.style.setProperty('--hero-dy', `${clampedY.toFixed(2)}px`);
                },
                { passive: true }
            );

            el.addEventListener('mouseleave', () => {
                el.style.setProperty('--hero-dx', '0px');
                el.style.setProperty('--hero-dy', '0px');
            });
        });

        // Pointer-tracked sheen & selective RGB/CMYK light on cards
        document.querySelectorAll('.skill-category, .project-card--creative').forEach((card) => {
            card.addEventListener(
                'mousemove',
                (e) => {
                    const rect = card.getBoundingClientRect();
                    card.style.setProperty('--card-mx', `${e.clientX - rect.left}px`);
                    card.style.setProperty('--card-my', `${e.clientY - rect.top}px`);
                },
                { passive: true }
            );
        });

        // Project preview subtle parallax
        document.querySelectorAll('.project-card').forEach((card) => {
            const frame = card.querySelector('.visual-frame');
            if (!frame) return;

            card.addEventListener(
                'mousemove',
                (e) => {
                    const rect = card.getBoundingClientRect();
                    const rx = (e.clientX - rect.left) / rect.width - 0.5;
                    const ry = (e.clientY - rect.top) / rect.height - 0.5;
                    frame.style.transform = `scale(1.018) translate3d(${rx * 8}px, ${ry * 6}px, 0)`;
                },
                { passive: true }
            );

            card.addEventListener('mouseleave', () => {
                frame.style.transform = '';
            });
        });

        // Magnetic buttons & controls
        document.querySelectorAll('.magnetic').forEach((el) => {
            el.addEventListener(
                'mousemove',
                (e) => {
                    const rect = el.getBoundingClientRect();
                    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.14;
                    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.18;
                    const clampedX = Math.max(-7, Math.min(7, dx));
                    const clampedY = Math.max(-5, Math.min(5, dy));
                    el.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0)`;
                },
                { passive: true }
            );

            el.addEventListener('mouseleave', () => {
                el.style.transform = '';
            });
        });
    }
})();
