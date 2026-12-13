// ============================================================
// MIPLACE GROUP — app.js
// Entrada principal: dados, inicialização e efeitos visuais
// Módulos: modules/ui.js, modules/catalog.js, modules/modal.js
// @ts-check
// ============================================================

(() => {
    'use strict';

    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

    /** @returns {void} */
    function forcePageTop() {
        const html = document.documentElement;
        const previous = html.style.scrollBehavior;
        html.style.scrollBehavior = 'auto';
        window.scrollTo(0, 0);
        html.scrollTop = 0;
        document.body.scrollTop = 0;
        html.style.scrollBehavior = previous;
    }

    forcePageTop();
    document.addEventListener('DOMContentLoaded', forcePageTop, { once: true });
    window.addEventListener('pageshow', event => {
        if (event.persisted) forcePageTop();
    });

    /** @type {AppState} */
    const state = {
        /** @type {HTMLElement | null} */
        backToTop: null,
        /** @type {HTMLElement | null} */
        scrollProgress: null,
        scrollTicking: false,
        /** @type {DOMRect | null} */
        parallaxRect: null,
        parallaxFrame: 0,
        parallaxX: 0,
        parallaxY: 0,
        /** @type {number} */
        navLinkFrame: 0,
        navLinkTargetX: 0,
        navLinkTargetY: 0,
        audio: {
            /** @type {HTMLAudioElement | null} */
            bg: null,
            /** @type {HTMLElement | null} */
            control: null,
            /** @type {HTMLElement | null} */
            icon: null,
            isPlaying: false
        }
    };

    /** @type {Product[]} */
    const productsData = [];

    /**
     * Backoff exponencial simples: 500ms, 1500ms, 4500ms.
     * @param {number} attempt
     * @returns {number}
     */
    function backoffMs(attempt) { return 500 * Math.pow(3, attempt); }

    /**
     * Carrega produtos.json com até MAX_RETRIES tentativas, exibindo uma
     * mensagem de erro inline caso todas falhem (em vez de silenciar).
     * @param {{ attempt?: number, maxRetries?: number, signal?: AbortSignal }} [opts]
     * @returns {Promise<boolean>} true se carregou com sucesso
     */
    async function loadPrecosFromJSON(opts = {}) {
        const { attempt = 0, maxRetries = 2, signal } = opts;
        const url = 'produtos.json';
        try {
            if (signal && signal.aborted) return false;
            const response = await fetch(url, { cache: 'no-cache', signal });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            productsData.length = 0;
            productsData.push(...data);
            return true;
        } catch (/** @type {unknown} */ err) {
            const aborted = signal?.aborted === true;
            const msg = /** @type {Error} */ (err).message;
            if (aborted) return false;
            console.warn(`[Miplace] produtos.json tentativa ${attempt + 1} falhou: ${msg}`);
            if (attempt < maxRetries) {
                await new Promise(r => setTimeout(r, backoffMs(attempt)));
                return loadPrecosFromJSON({ ...opts, attempt: attempt + 1 });
            }
            showProdutosLoadError();
            return false;
        }
    }

    /**
     * Exibe uma notificação inline no topo do grid com botão de retry manual.
     * @returns {void}
     */
    function showProdutosLoadError() {
        const grid = document.getElementById('products-grid');
        if (!grid) return;
        // Evita duplicar a mensagem se o usuário já viu o erro
        if (document.getElementById('produtos-error-banner')) return;
        const banner = document.createElement('div');
        banner.id = 'produtos-error-banner';
        banner.className = 'col-span-full flex flex-col items-center justify-center py-16 px-6 text-center mb-8';
        banner.style.cssText = 'background-color:#fef2f2;border:1px solid #8c1d1d;color:#141414;';
        banner.innerHTML = `
            <svg class="mi-icon text-3xl mb-4" style="color:#8c1d1d;" aria-hidden="true"><use href="#mi-warning"></use></svg>
            <h3 class="font-serif text-xl mb-2" style="color:#8c1d1d;">Não conseguimos carregar o catálogo</h3>
            <p class="font-sans text-xs mb-4" style="color:#4a4641;">Verifique sua conexão e tente novamente.</p>
            <button type="button" id="produtos-retry-btn" class="font-sans uppercase tracking-widest text-xs font-bold px-6 py-2" style="background-color:#141414;color:#f5f2ea;">Tentar novamente</button>
        `;
        grid.prepend(banner);
        const btn = /** @type {HTMLButtonElement | null} */ (document.getElementById('produtos-retry-btn'));
        btn?.addEventListener('click', async () => {
            banner.remove();
            const ok = await loadPrecosFromJSON();
            if (ok) {
                window.renderFilters();
                window.renderProducts();
                if (typeof window.startGridCarousel === 'function') window.startGridCarousel();
                if (window.MiplaceWishlist) window.MiplaceWishlist.refresh();
                if (typeof window.initProductRoute === 'function') window.initProductRoute();
            }
        }, { once: true });
    }

    /** @returns {void} */
    function setupHeroVideo() {
        const video = document.getElementById('hero-video');
        if (!(video instanceof HTMLVideoElement)) return;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const conn = /** @type {Navigator & { connection?: { saveData?: boolean } }} */ (navigator).connection;
        const saveData = conn?.saveData === true;
        if (reduced || saveData) {
            video.removeAttribute('autoplay');
            video.pause();
        }
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                video.pause();
            } else if (!reduced && !saveData) {
                video.play().catch(() => {});
            }
        });
    }

    /** @returns {void} */
    function setupParallax() {
        const heroParallax = document.getElementById('hero-parallax');
        if (!(heroParallax instanceof HTMLElement)) return;

        const updateRect = () => {
            state.parallaxRect = heroParallax.getBoundingClientRect();
        };
        updateRect();
        if (window.MiplaceScroll) {
            window.MiplaceScroll.subscribe(() => updateRect());
        } else {
            window.addEventListener('scroll', updateRect, { passive: true });
        }
        window.addEventListener('resize', updateRect, { passive: true });

        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        document.addEventListener('mousemove', e => {
            if (reduced.matches || !state.parallaxRect) return;
            const r = state.parallaxRect;
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            state.parallaxX = (e.clientX - cx) / window.innerWidth * 12;
            state.parallaxY = (e.clientY - cy) / window.innerHeight * 8;
            if (state.parallaxFrame) return;
            state.parallaxFrame = requestAnimationFrame(() => {
                heroParallax.style.transform = `translate(${state.parallaxX}px, ${state.parallaxY}px)`;
                state.parallaxFrame = 0;
            });
        }, { passive: true });
    }

    /** @returns {void} */
    function setupMagneticLinks() {
        const nav = document.querySelector('nav.desktop-nav');
        if (!(nav instanceof HTMLElement)) return;
        const links = nav.querySelectorAll('a');
        if (!links.length) return;
        links.forEach(l => l.classList.add('magnetic-link'));

        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        /** @type {Map<Element, DOMRect>} */
        const linkRects = new Map();
        /** @type {HTMLElement | null} */
        let currentLink = null;

        const invalidateRects = () => linkRects.clear();
        window.addEventListener('resize', invalidateRects, { passive: true });
        if (window.MiplaceScroll) {
            window.MiplaceScroll.subscribe(() => invalidateRects());
        } else {
            window.addEventListener('scroll', invalidateRects, { passive: true });
        }

        nav.addEventListener('mousemove', e => {
            if (reduced.matches) return;
            const target = /** @type {Element} */ (/** @type {unknown} */ (e.target));
            const link = target.closest('a');
            if (!(link instanceof HTMLElement) || link === currentLink) return;
            if (currentLink) currentLink.style.transform = 'translate(0,0)';
            currentLink = link;
            let rect = linkRects.get(link);
            if (!rect) { rect = link.getBoundingClientRect(); linkRects.set(link, rect); }
            state.navLinkTargetX = (e.clientX - rect.left - rect.width / 2) * 0.25;
            state.navLinkTargetY = (e.clientY - rect.top - rect.height / 2) * 0.25;
            if (!state.navLinkFrame) {
                state.navLinkFrame = requestAnimationFrame(() => {
                    if (currentLink) {
                        currentLink.style.transform = `translate(${state.navLinkTargetX}px, ${state.navLinkTargetY}px)`;
                    }
                    state.navLinkFrame = 0;
                });
            }
        });

        nav.addEventListener('mouseleave', () => {
            if (currentLink instanceof HTMLElement) currentLink.style.transform = 'translate(0,0)';
            currentLink = null;
        });
    }

    /** @returns {void} */
    function setupRipple() {
        const grid = document.getElementById('products-grid');
        if (!grid) return;
        grid.addEventListener('click', e => {
            if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
            const target = /** @type {Element} */ (/** @type {unknown} */ (e.target));
            const card = target.closest('.img-zoom-container');
            if (!(card instanceof HTMLElement)) return;
            const rect = card.getBoundingClientRect();
            const size = Math.max(rect.width, rect.height);
            const ripple = document.createElement('span');
            ripple.className = 'ripple-effect';
            ripple.style.cssText = `
                width: ${size}px; height: ${size}px;
                left: ${e.clientX - rect.left - size / 2}px;
                top:  ${e.clientY - rect.top - size / 2}px;
            `;
            card.appendChild(ripple);
            ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
        });
    }

    /** @returns {void} */
    function setupScroll() {
        // Consome o motor único de modules/scroll.js (um listener + rAF p/ todo o site)
        const applyState = (/** @type {{ scrollY: number, progress: number }} */ s) => {
            document.body.classList.toggle('is-scrolled', s.scrollY > 280);
            if (state.scrollProgress) state.scrollProgress.style.width = (s.progress * 100) + '%';
            if (state.backToTop) {
                const visible = s.scrollY > 400;
                state.backToTop.style.opacity = visible ? '1' : '0';
                state.backToTop.style.pointerEvents = visible ? 'auto' : 'none';
            }
        };
        if (window.MiplaceScroll) {
            window.MiplaceScroll.subscribe(applyState);
        } else {
            window.addEventListener('scroll', () => {
                const max = document.documentElement.scrollHeight - document.documentElement.clientHeight;
                const y = document.body.scrollTop || document.documentElement.scrollTop;
                applyState({ scrollY: y, progress: max > 0 ? y / max : 0 });
            }, { passive: true });
        }
        if (state.backToTop) {
            state.backToTop.addEventListener('click', () => { window.scrollTo({ top: 0, behavior: 'smooth' }); });
        }
    }

    /**
     * Trilha de fundo com controle explícito e volume baixo.
     * A música só começa no clique do botão: o navegador libera áudio
     * após um gesto e o controle mantém o estado previsível.
     * @returns {void}
     */
    function setupAudio() {
        const bg = document.getElementById('bg-music');
        const control = document.getElementById('audio-control');
        const icon = document.getElementById('audio-icon');
        const pulse = document.getElementById('audio-pulse');
        if (!(bg instanceof HTMLAudioElement) || !(control instanceof HTMLElement) || !(icon instanceof HTMLElement)) return;

        const TARGET_VOLUME = 0.07;
        let isPlaying = false;
        let isLoading = false;
        let fadeFrame = 0;
        let pauseTimer = 0;

        const t = (/** @type {string} */ key, /** @type {string} */ fallback) => window.MiplaceI18n?.t(key) || fallback;

        const setVisualState = () => {
            control.classList.toggle('is-playing', isPlaying);
            control.classList.toggle('is-loading', isLoading);
            control.setAttribute('aria-pressed', String(isPlaying));
            control.setAttribute('aria-busy', String(isLoading));
            control.setAttribute('aria-label', t(isPlaying ? 'audio.pause' : 'audio.play', isPlaying ? 'Pausar música de fundo' : 'Ativar música de fundo'));
            control.title = t('audio.title', 'Música de fundo');
            const iconUse = icon.querySelector('use');
            if (iconUse) {
                iconUse.setAttribute('href', isPlaying ? '#mi-pause' : (isLoading ? '#mi-spinner' : '#mi-music'));
            }
            icon.classList.toggle('mi-icon--spin', isLoading);
            if (pulse) pulse.classList.toggle('hidden', isPlaying);
        };

        /**
         * @param {number} target
         * @param {number} duration
         * @returns {void}
         */
        const fadeTo = (target, duration) => {
            cancelAnimationFrame(fadeFrame);
            const start = performance.now();
            const initial = bg.volume;
            const step = (/** @type {DOMHighResTimeStamp} */ now) => {
                const progress = Math.min((now - start) / duration, 1);
                bg.volume = initial + (target - initial) * progress;
                if (progress < 1) fadeFrame = requestAnimationFrame(step);
            };
            fadeFrame = requestAnimationFrame(step);
        };

        /** Pré-carrega ao passar o mouse ou focar o botão, sem tocar. */
        const warm = () => {
            if (bg.readyState > 0 || isLoading) return;
            bg.preload = 'auto';
            bg.load();
        };

        const play = () => {
            if (isLoading) return;
            window.clearTimeout(pauseTimer);
            isLoading = true;
            setVisualState();
            bg.volume = 0;
            bg.play().then(() => {
                isPlaying = true;
                isLoading = false;
                setVisualState();
                fadeTo(TARGET_VOLUME, 1200);
            }).catch(err => {
                console.log('Não foi possível tocar a música:', err);
                isPlaying = false;
                isLoading = false;
                setVisualState();
            });
        };

        const pause = () => {
            isPlaying = false;
            setVisualState();
            fadeTo(0, 220);
            window.clearTimeout(pauseTimer);
            pauseTimer = window.setTimeout(() => {
                bg.pause();
            }, 230);
        };

        const toggle = () => { if (isPlaying) pause(); else play(); };

        bg.addEventListener('play', () => {
            if (isPlaying) return;
            isPlaying = true;
            setVisualState();
        });
        bg.addEventListener('pause', () => {
            if (!isPlaying) return;
            isPlaying = false;
            setVisualState();
        });

        control.addEventListener('click', event => {
            event.stopPropagation();
            toggle();
        });
        control.addEventListener('pointerenter', warm, { passive: true });
        control.addEventListener('focus', warm);

        // Autoplay no primeiro clique em qualquer área da página. O botão
        // de música é a única forma de pausar; clicar fora não interrompe.
        // O capture garante que o gesto seja lido antes de stopPropagation.
        document.addEventListener('click', event => {
            const target = /** @type {Node | null} */ (event.target);
            if (target && control.contains(target)) return;
            if (!isPlaying) play();
        }, { once: true, capture: true });

        setVisualState();
        window.addEventListener('miplace:localechange', setVisualState);
    }

    /** @returns {void} */
    function setupShimmer() {
        const grid = document.getElementById('products-grid');
        if (!grid) return;
        grid.querySelectorAll('.img-zoom-container').forEach(el => el.classList.add('card-shimmer'));
    }

    /** @returns {void} */
    function setupImageErrorFallback() {
        document.addEventListener('error', e => {
            const target = /** @type {EventTarget | null} */ (e.target);
            const img = /** @type {HTMLImageElement | null} */ (target);
            if (!img || img.tagName?.toLowerCase() !== 'img') return;
            const src = img.getAttribute('src');
            if (!src || img.src.startsWith('data:')) return;
            if (!img.dataset.originalSrc) img.dataset.originalSrc = src;
            const originalSrc = img.dataset.originalSrc;
            if (!originalSrc) return;
            if (!img.dataset.fallback) { img.dataset.fallback = 'lower'; img.src = originalSrc.toLowerCase(); }
            else if (img.dataset.fallback === 'lower') { img.dataset.fallback = 'jpg'; img.src = originalSrc.toLowerCase().replace('.png', '.jpg'); }
            else if (img.dataset.fallback === 'jpg') { img.dataset.fallback = 'upper'; img.src = originalSrc.replace('.png', '.PNG').replace('.jpg', '.JPG'); }
            else { img.onerror = null; }
        }, false);
    }

    /** @returns {void} */
    function setupContactDropdown() {
        document.addEventListener('click', e => {
            const target = /** @type {Node} */ (e.target);
            const container = document.querySelector('.dropdown-container');
            if (container && !container.contains(target)) {
                const menu = document.getElementById('contato-menu');
                const icon = document.getElementById('contato-icon');
                if (menu && !menu.classList.contains('opacity-0')) {
                    menu.classList.add('opacity-0', 'invisible');
                    menu.classList.remove('opacity-100', 'visible');
                    if (icon) icon.style.transform = 'scale(1)';
                }
            }
        });
    }

    /** @returns {void} */
    function setupInlineDelegation() {
        document.addEventListener('click', e => {
            const target = /** @type {Element} */ (/** @type {unknown} */ (e.target));
            if (target.closest('[data-toggle-contato]')) {
                window.toggleContato();
                return;
            }
            if (target.closest('[data-clear-search]')) {
                window.clearSearch();
                return;
            }
        });
    }

    /** @returns {void} */
    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;

        const local = ['localhost', '127.0.0.1', ''].includes(window.location.hostname);
        if (local) {
            // Em desenvolvimento, o SW só atrapalha: serve JS/CSS antigos
            // enquanto os arquivos mudam. Desregistra e limpa o cache local.
            navigator.serviceWorker.getRegistrations()
                .then(regs => Promise.all(regs.map(reg => reg.unregister())))
                .catch(() => {});
            if ('caches' in window) {
                caches.keys()
                    .then(keys => Promise.all(keys.map(key => caches.delete(key))))
                    .catch(() => {});
            }
            return;
        }

        navigator.serviceWorker.register('/sw.js')
            .then(reg => console.log('[PWA] Service Worker registrado:', reg.scope))
            .catch(err => console.warn('[PWA] Falha:', err));
    }

    /** @returns {void} */
    function init() {
        state.backToTop = document.getElementById('back-to-top');
        state.scrollProgress = document.getElementById('scroll-progress');

        if (typeof window.initCatalog === 'function') window.initCatalog();
        if (typeof window.initModal === 'function') window.initModal();
        if (typeof window.initSearch === 'function') window.initSearch();
        if (typeof window.initScrollReveal === 'function') window.initScrollReveal();
        loadPrecosFromJSON().then(ok => {
            if (!ok) return;  // erro já exibido por showProdutosLoadError
            window.renderFilters();
            window.renderProducts();
            if (typeof window.startGridCarousel === 'function') window.startGridCarousel();
            if (window.MiplaceWishlist) window.MiplaceWishlist.refresh();
            if (typeof window.initProductRoute === 'function') window.initProductRoute();
        });
        window.renderContactDropdown('contato-dropdown-content');
        window.renderContactLinks('contact-store-list');
        window.renderStoreCards('stores-grid');
        if (typeof window.refreshCorporateReveal === 'function') window.refreshCorporateReveal();

        setupContactDropdown();
        setupInlineDelegation();
        registerServiceWorker();
        setupScroll();
        setupAudio();
        setupHeroVideo();
        setupParallax();
        setupMagneticLinks();
        setupRipple();
        setupShimmer();
        setupImageErrorFallback();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // Expor estado compartilhado para outros módulos sem poluir window com `var`
    window.MiplaceState = state;
    window.MiplaceProducts = productsData;
})();
