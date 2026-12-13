// ============================================================
// MIPLACE MAGAZINE — catalog.js
// Catálogo: filtros, busca, renderização de produtos, carrossel
// @ts-check
// ============================================================

(() => {
    'use strict';

    // Reutiliza a implementação centralizada em modules/ui.js (DRY)
    const escapeHTML = /** @type {(s: unknown) => string} */ (window.escapeHTML);
    const debounce = /** @type {<F extends (...args: any[]) => any>(fn: F, delay: number) => (...args: Parameters<F>) => void} */ (window.debounce);

    /** @returns {CatalogState} */
    function getStore() { return state; }

    const productsData = () => window.MiplaceProducts || [];

    /** @type {CatalogState} */
    const state = {
        currentFilter: 'Todos',
        currentSearch: '',
        currentPriceRange: 'all',
        gridCarouselInterval: null,
        kbToggle: false,
        visibleIds: /** @type {Set<HTMLElement>} */ (new Set()),
        intersectionObserver: null,
        visibilityPaused: false,
        interactionPaused: false
    };

    /**
     * Normaliza para busca: minúsculas, sem acentos e sem pontuação extra.
     * @param {unknown} value
     * @returns {string}
     */
    function normalizeSearchText(value) {
        return String(value ?? '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/\s+/g, ' ')
            .trim();
    }

    /**
     * Faixas de preço do filtro rápido (valores em BRL).
     * @type {Record<string, (p: Product) => boolean>}
     */
    const priceRanges = {
        all: () => true,
        'on-request': p => p.availability === 'on-request',
        'up-to-1599': p => p.availability !== 'on-request' && typeof p.priceValue === 'number' && p.priceValue <= 1599,
        '1600-2499': p => p.availability !== 'on-request' && typeof p.priceValue === 'number' && p.priceValue >= 1600 && p.priceValue <= 2499,
        '2500-3499': p => p.availability !== 'on-request' && typeof p.priceValue === 'number' && p.priceValue >= 2500 && p.priceValue <= 3499,
        'above-3499': p => p.availability !== 'on-request' && typeof p.priceValue === 'number' && p.priceValue >= 3500
    };

    /** @type {CatalogFilter[]} */
    const brands = ['Todos', 'Tablets', 'Honor', 'iPhone', 'Motorola', 'Poco', 'Realme', 'Redmi', 'Samsung', 'Tecno'];

    // Ordenação alfabética da coleção: A→Z, sem diferenciar maiúsculas e com
    // números naturais (G6 < G15). pt-BR para corretor de acentos.
    const nameCollator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });



    /** @returns {void} */
    function renderFilters() {
        const container = document.getElementById('category-filters');
        if (!container) return;
        container.innerHTML = brands.map(brand => `
            <button type="button" data-brand="${escapeHTML(brand)}" class="filter-btn${state.currentFilter === brand ? ' is-active' : ''}" aria-pressed="${state.currentFilter === brand ? 'true' : 'false'}">
                ${escapeHTML(brand)}
            </button>
        `).join('');
    }

    /**
     * @param {string} brand
     * @returns {void}
     */
    function setFilter(brand) {
        state.currentFilter = /** @type {CatalogState['currentFilter']} */ (brand);
        window.trackEvent?.('filter_brand', { brand_name: brand });
        renderFilters();
        const grid = document.getElementById('products-grid');
        if (grid) {
            grid.innerHTML = Array.from({ length: 6 }).map(() => `
                <div class="pb-8 flex flex-col gap-4" style="border-bottom:1px solid rgba(20,20,20,0.2);">
                    <div class="w-full aspect-video rounded-sm animate-pulse" style="background-color:#ebe7dd;"></div>
                    <div class="h-3 rounded-sm w-1/3 animate-pulse" style="background-color:#ebe7dd;"></div>
                    <div class="h-6 rounded-sm w-3/4 animate-pulse" style="background-color:#ebe7dd;"></div>
                    <div class="h-3 rounded-sm w-1/2 animate-pulse" style="background-color:#ebe7dd;"></div>
                </div>`).join('');
        }
        requestAnimationFrame(() => {
            renderProducts();
            startGridCarousel();
        });
    }

    /**
     * @param {string} range
     * @returns {void}
     */
    function setPriceRange(range) {
        state.currentPriceRange = priceRanges[range] ? range : 'all';
        renderProducts();
        startGridCarousel();
    }

    /** @returns {void} */
    function clearSearch() {
        const input = document.getElementById('search-input');
        const clearBtn = document.getElementById('search-clear');
        const searchIcon = document.getElementById('search-icon');
        if (input instanceof HTMLInputElement) input.value = '';
        state.currentSearch = '';
        clearBtn?.classList.add('hidden');
        searchIcon?.classList.remove('hidden');
        renderProducts();
        startGridCarousel();
    }

    /**
     * @param {string} term
     * @returns {string}
     */
    function renderEmptyState(term) {
        return `<div class="col-span-full flex flex-col items-center justify-center py-24 text-center">
            <svg class="mi-icon text-4xl mb-6" style="color:rgba(20,20,20,0.2);" aria-hidden="true"><use href="#mi-search"></use></svg>
            <h3 class="font-serif text-3xl mb-3" style="color:#141414;">Nenhum produto encontrado</h3>
            <p class="font-sans text-sm mb-8" style="color:#4a4641;">Não há produtos para <strong>${escapeHTML(term)}</strong> no momento.</p>
            <button type="button" data-action="reset-search" class="font-sans uppercase tracking-widest text-xs font-bold px-8 py-3 btn-hover-ink-border">
                Ver todos os produtos
            </button>
        </div>`;
    }

    /** @returns {void} */
    function renderProducts() {
        const container = document.getElementById('products-grid');
        if (!container) return;
        const searchCount = document.getElementById('search-count');
        const data = productsData();
        const collectionTotal = document.getElementById('collection-total');
        if (collectionTotal) collectionTotal.textContent = String(data.length);
        /** @type {Product[]} */
        let filtered = state.currentFilter === 'Todos'
            ? data
            : state.currentFilter === 'Tablets'
                ? data.filter(/** @param {Product} p */ p => p.category === 'Tablet')
                : data.filter(/** @param {Product} p */ p => p.brand === state.currentFilter);
        const priceFilter = priceRanges[state.currentPriceRange] || priceRanges.all;
        filtered = filtered.filter(priceFilter);
        if (state.currentSearch.length > 0) {
            const tokens = state.currentSearch.split(' ').filter(Boolean);
            filtered = filtered.filter(/** @param {Product} p */ p => {
                const priceText = typeof p.priceValue === 'number'
                    ? `${p.priceValue} ${window.formatBRL(p.priceValue)}`
                    : (p.availability === 'on-request' ? 'sob consulta' : '');
                const searchableText = normalizeSearchText(
                    [p.name, p.brand, p.category || 'Celular', p.description || '', ...(p.specs || []).map(/** @param {ProductSpec} s */ s => s.value), priceText].join(' ')
                );
                return tokens.every(token => searchableText.includes(token));
            });
        }
        // Coleção agrupada por marca em ordem alfabética e, dentro de cada
        // marca, por modelo. O primeiro card vira o destaque visual; o selo
        // "Destaque" continua vindo do campo highlight, sem mudar a ordem.
        // Copia antes de ordenar para não mutar window.MiplaceProducts.
        filtered = filtered.slice().sort((a, b) => {
            const byBrand = nameCollator.compare(a.brand, b.brand);
            return byBrand !== 0 ? byBrand : nameCollator.compare(a.name, b.name);
        });
        if (searchCount) {
            searchCount.textContent = state.currentSearch.length > 0
                ? `${filtered.length} resultado${filtered.length !== 1 ? 's' : ''} encontrado${filtered.length !== 1 ? 's' : ''}`
                : '';
        }
        if (filtered.length === 0) {
            container.innerHTML = renderEmptyState(state.currentSearch.length > 0 ? `"${state.currentSearch}"` : state.currentFilter);
            return;
        }
        container.innerHTML = filtered.map(/** @param {Product} p, @param {number} index */ (p, index) => {
            const isFeatured = index === 0;
            const gridClass = isFeatured ? 'md:col-span-2 lg:col-span-2 pb-8 md:pb-0 md:pr-8' : 'pb-8';
            const titleSize = isFeatured ? 'text-4xl md:text-5xl' : 'text-2xl';
            const imgAttrs = `width="800" height="450" loading="${index === 0 ? 'eager' : 'lazy'}"${index === 0 ? ' fetchpriority="high"' : ''} decoding="async"`;
            const imageContent = p.gallery && p.gallery.length > 1
                ? `<img src="${escapeHTML(p.image)}" alt="${escapeHTML(p.name)}" ${imgAttrs} class="w-full h-full object-cover img-zoom transition-opacity duration-500 grid-gallery-img" data-product-id="${p.id}" data-current-idx="0">`
                : (p.image
                    ? `<img src="${escapeHTML(p.image)}" alt="${escapeHTML(p.name)}" ${imgAttrs} class="w-full h-full object-cover img-zoom">`
                    : `<svg class="mi-icon text-5xl img-zoom" style="color:rgba(20,20,20,0.2);" aria-hidden="true"><use href="#mi-mobile"></use></svg>`);
            const microSpecs = p.specs && p.specs.length > 0
                ? p.specs.slice(0, 2).map(/** @param {ProductSpec} s */ s => s.value.split(' ')[0] + ' ' + (s.value.split(' ')[1] || '')).join(' • ')
                : '';
            const wishlistActive = window.MiplaceWishlist?.has(p.id);
            return `
            <div class="${gridClass} group flex flex-col justify-between h-full" data-reveal data-tilt data-id="${p.id}" style="border-bottom:1px solid rgba(20,20,20,0.2); --reveal-delay: ${(index % 4) * 90}ms;">
                <div>
                    <div class="product-img-wrap w-full aspect-video flex items-center justify-center mb-6 img-zoom-container card-shimmer relative cursor-pointer overflow-hidden" style="background-color:#ebe7dd;" data-open-product="${p.id}">
                        ${p.highlight ? '<span class="absolute top-4 left-4 text-[10px] uppercase tracking-widest px-3 py-1.5" style="background-color:#141414;color:#f5f2ea;z-index:30;">Destaque</span>' : ''}
                        <div class="w-full h-full relative reveal-img" data-parallax data-speed="${index % 2 === 0 ? '0.05' : '0.07'}" style="z-index:0;">${imageContent}</div>
                        <div class="specular" aria-hidden="true" style="pointer-events:none;"></div>
                        <button type="button" data-open-product="${p.id}" aria-label="Ver detalhes de ${escapeHTML(p.name)}" class="card-open-btn absolute inset-0 w-full h-full" style="z-index:15;background:transparent;border:0;padding:0;cursor:pointer;"><span class="sr-only">Ver detalhes de ${escapeHTML(p.name)}</span></button>
                        <div class="ver-detalhes-overlay absolute inset-0 flex items-center justify-center" style="pointer-events:none;background-color:rgba(20,20,20,0.45); backdrop-filter:blur(3px); -webkit-backdrop-filter:blur(3px); z-index:20;">
                            <span class="ver-detalhes-label font-sans uppercase tracking-[0.2em] text-xs font-bold px-6 py-3" style="color:#f5f2ea; border:1px solid #f5f2ea; background-color:rgba(20,20,20,0.55);">Ver Detalhes</span>
                        </div>
                        <button type="button" data-wishlist-toggle="${p.id}" data-wishlist-source="card" data-wishlist-name="${escapeHTML(p.name)}" aria-pressed="${wishlistActive ? 'true' : 'false'}" aria-label="${wishlistActive ? 'Remover' : 'Adicionar'} ${escapeHTML(p.name)} ${wishlistActive ? 'dos' : 'aos'} favoritos" class="wishlist-btn ${wishlistActive ? 'is-active' : ''}">
                            <svg class="mi-icon heart-outline" aria-hidden="true"><use href="#mi-heart-regular"></use></svg>
                            <svg class="mi-icon heart-filled" aria-hidden="true"><use href="#mi-heart-solid"></use></svg>
                        </button>
                    </div>
                    <div class="flex justify-between items-end mb-3 pb-2" style="border-bottom:1px solid rgba(20,20,20,0.1);">
                        <span class="font-sans text-[10px] font-bold uppercase tracking-[0.2em]" style="color:#4a4641;">${escapeHTML(p.brand)}</span>
                        <span class="font-sans text-[9px] uppercase tracking-widest" style="color:#675f55;">Ref. ${String(p.id).padStart(3, '0')}</span>
                    </div>
                    <h3 class="font-serif ${titleSize} leading-none tracking-tight mb-2" style="color:#141414;">${escapeHTML(p.name)}</h3>
                    ${microSpecs ? `<p class="font-sans text-[10px] uppercase tracking-[0.15em] truncate" style="color:#675f55;">${escapeHTML(microSpecs)}</p>` : ''}
                </div>
                <div class="mt-6 flex items-end justify-between pt-4" style="border-top:1px solid rgba(20,20,20,0.1);">
                    <div class="font-sans text-sm">
                        ${p.availability === 'on-request'
                            ? `<span class="block text-[10px] uppercase tracking-widest mb-1" style="color:#4a4641;">Consulte a loja</span><span class="font-bold text-base leading-tight block" style="color:#141414;">Sob Consulta</span>`
                            : typeof p.priceValue === 'number'
                                ? `<span class="block text-[10px] uppercase tracking-widest mb-1" style="color:#4a4641;">A partir de</span><span class="font-bold text-base leading-tight block" style="color:#141414;">${escapeHTML(window.formatBRL(p.priceValue))}</span>`
                                : `<span class="block text-[10px] uppercase tracking-widest mb-1" style="color:#4a4641;">Entre em Contato</span><span class="font-bold text-xs leading-tight block" style="color:#141414;">Confirmar disponibilidade</span>`
                        }
                    </div>
                    <button type="button" data-open-product="${p.id}" aria-label="Ver detalhes de ${escapeHTML(p.name)}" class="w-8 h-8 flex items-center justify-center rounded-full transition-all duration-300" style="border:1px solid rgba(20,20,20,0.3); color:#141414;" title="Ver detalhes">
                        <svg class="mi-icon text-[10px]" aria-hidden="true"><use href="#mi-arrow-right"></use></svg>
                    </button>
                </div>
            </div>`;
        }).join('');
        // Recém-renderizados precisam (re)entrar no scroll reveal e nos efeitos 3D
        if (window.initRevealIn) window.initRevealIn(container);
        if (window.initCardEffects) window.initCardEffects(container);
    }

    /** @returns {void} */
    function initSearch() {
        const input = document.getElementById('search-input');
        const clearBtn = document.getElementById('search-clear');
        const searchIcon = document.getElementById('search-icon');
        if (!(input instanceof HTMLInputElement)) return;

        const debouncedSearch = debounce(() => {
            state.currentSearch = normalizeSearchText(input.value);
            if (state.currentSearch.length > 0) {
                clearBtn?.classList.remove('hidden');
                searchIcon?.classList.add('hidden');
            } else {
                clearBtn?.classList.add('hidden');
                searchIcon?.classList.remove('hidden');
            }
            renderProducts();
            startGridCarousel();
        }, 200);

        input.addEventListener('input', debouncedSearch);
    }

    /**
     * @param {HTMLImageElement} img
     * @param {number} delay
     * @returns {void}
     */
    function transitionCard(img, delay) {
        const productId = parseInt(img.getAttribute('data-product-id') || '0', 10);
        const product = productsData().find(/** @param {Product} p */ p => p.id === productId);
        const gallery = product?.gallery;
        if (!gallery || gallery.length <= 1) return;
        const group = img.closest('.group');
        if (state.interactionPaused) return;
        if (group && (group.matches(':hover') || group.matches(':focus-within'))) return;
        const currentIdx = parseInt(img.getAttribute('data-current-idx') || '0', 10);
        let randomIdx;
        do { randomIdx = Math.floor(Math.random() * gallery.length); }
        while (randomIdx === currentIdx && gallery.length > 1);
        setTimeout(() => {
            img.style.opacity = '0';
            img.style.transform = 'scale(1.0) translate(0,0)';
            img.style.transition = 'opacity 0.8s cubic-bezier(0.4, 0, 0.2, 1), transform 0.8s ease';
            setTimeout(() => {
                if (!img.isConnected) return;
                delete img.dataset.fallback;
                delete img.dataset.originalSrc;
                img.src = gallery[randomIdx];
                img.setAttribute('data-current-idx', String(randomIdx));
                img.style.transition = 'opacity 0.9s cubic-bezier(0.4, 0, 0.2, 1), transform 8s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
                img.style.opacity = '1';
                const kbClass = state.kbToggle ? 'kb-active' : 'kb-alt';
                img.classList.remove('kb-active', 'kb-alt');
                void img.offsetWidth;
                img.classList.add(kbClass);
            }, 850);
        }, delay);
    }

    /**
     * @template T
     * @param {T[]} arr
     * @returns {T[]}
     */
    function shuffle(arr) {
        const copy = arr.slice();
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }

    /** @returns {void} */
    function startGridCarousel() {
        if (state.gridCarouselInterval) {
            clearInterval(state.gridCarouselInterval);
            state.gridCarouselInterval = null;
        }
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        /** @type {HTMLImageElement[]} */
        const images = Array.from(document.querySelectorAll('.grid-gallery-img'));
        if (!images.length) return;
        images.forEach((img, i) => img.classList.add(i % 2 === 0 ? 'kb-active' : 'kb-alt'));
        state.visibleIds = new Set(images.map(/** @param {HTMLImageElement} i */ i => i));

        if (state.intersectionObserver) state.intersectionObserver.disconnect();
        state.intersectionObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) state.visibleIds.add(/** @type {HTMLElement} */ (entry.target));
                else state.visibleIds.delete(/** @type {HTMLElement} */ (entry.target));
            });
        }, { threshold: 0.1 });
        images.forEach(img => state.intersectionObserver?.observe(img));

        const tick = () => {
            if (state.visibilityPaused || state.interactionPaused) return;
            const visible = images.filter(i => state.visibleIds.has(i));
            if (!visible.length) return;
            state.kbToggle = !state.kbToggle;
            const shuffled = shuffle(visible);
            shuffled.slice(0, Math.min(15, shuffled.length)).forEach((img, i) => transitionCard(img, i * (300 + Math.random() * 400)));
        };
        state.gridCarouselInterval = setInterval(tick, 7000);
    }

    /** @returns {void} */
    function pauseCarousel() { state.visibilityPaused = true; }
    /** @returns {void} */
    function resumeCarousel() { state.visibilityPaused = false; }

    /** @returns {void} */
    function setupDelegation() {
        const grid = document.getElementById('products-grid');
        if (!grid) return;
        grid.addEventListener('click', e => {
            const target = /** @type {HTMLElement} */ (e.target);
            const wishlistBtn = target.closest('[data-wishlist-toggle]');
            if (wishlistBtn instanceof HTMLElement) {
                e.preventDefault();
                e.stopPropagation();
                const id = parseInt(wishlistBtn.getAttribute('data-wishlist-toggle') || '0', 10);
                if (Number.isFinite(id) && window.MiplaceWishlist) {
                    window.MiplaceWishlist.toggle(id);
                }
                return;
            }
            const trigger = target.closest('[data-open-product]');
            if (!(trigger instanceof HTMLElement)) return;
            const id = parseInt(trigger.getAttribute('data-open-product') || '0', 10);
            if (!Number.isFinite(id)) return;
            // Imagem de origem alimenta o morph FLIP (card -> modal)
            const holder = trigger.closest('.group') || trigger;
            const srcImg = holder.querySelector('img');
            if (typeof window.openModal === 'function') {
                window.openModal(id, srcImg instanceof HTMLImageElement ? srcImg : null);
            }
        });

        const filters = document.getElementById('category-filters');
        if (filters) {
            filters.addEventListener('click', e => {
                const target = /** @type {HTMLElement} */ (e.target);
                const btn = target.closest('.filter-btn');
                if (!(btn instanceof HTMLElement)) return;
                setFilter(btn.getAttribute('data-brand') || 'Todos');
            });
        }

        // Pausa o carrossel enquanto o usuário explora um card (mouse ou teclado)
        grid.addEventListener('mouseover', e => {
            const target = /** @type {HTMLElement} */ (e.target);
            if (target.closest('.group')) state.interactionPaused = true;
        });
        grid.addEventListener('mouseout', e => {
            const related = /** @type {Node | null} */ (e.relatedTarget);
            if (!related || !grid.contains(related) || !(related instanceof HTMLElement) || !related.closest('.group')) {
                state.interactionPaused = false;
            }
        });
        grid.addEventListener('focusin', () => { state.interactionPaused = true; });
        grid.addEventListener('focusout', e => {
            const related = /** @type {Node | null} */ (e.relatedTarget);
            if (!related || !grid.contains(related)) state.interactionPaused = false;
        });

        const priceFilter = document.getElementById('price-filter');
        if (priceFilter instanceof HTMLSelectElement) {
            priceFilter.addEventListener('change', () => setPriceRange(priceFilter.value));
        }

        document.addEventListener('click', e => {
            const target = /** @type {HTMLElement} */ (e.target);
            const reset = target.closest('[data-action="reset-search"]');
            if (!reset) return;
            if (priceFilter instanceof HTMLSelectElement) priceFilter.value = 'all';
            state.currentPriceRange = 'all';
            setFilter('Todos');
            clearSearch();
        });

        // Reagir a mudanças globais na wishlist: atualizar estado visual dos botões
        if (window.MiplaceWishlist) {
            window.MiplaceWishlist.subscribe(updateWishlistButtons);
        }
    }

    /**
     * @param {Set<number>} activeIds
     * @returns {void}
     */
    function updateWishlistButtons(activeIds) {
        document.querySelectorAll('[data-wishlist-toggle]').forEach(btn => {
            if (!(btn instanceof HTMLElement)) return;
            const id = parseInt(btn.getAttribute('data-wishlist-toggle') || '0', 10);
            const active = activeIds.has(id);
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
            const name = btn.getAttribute('data-wishlist-name') || '';
            btn.setAttribute('aria-label', `${active ? 'Remover' : 'Adicionar'} ${name} ${active ? 'dos' : 'aos'} favoritos`);
        });
    }

    /** @returns {void} */
    function setupVisibility() {
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) pauseCarousel();
            else resumeCarousel();
        });
    }

    // Expor API pública usada por app.js e pelo HTML inline
    window.MiplaceCatalog = { getStore, brands };
    window.renderFilters = renderFilters;
    window.renderProducts = renderProducts;
    window.startGridCarousel = startGridCarousel;
    window.setFilter = setFilter;
    window.setPriceRange = setPriceRange;
    window.clearSearch = clearSearch;
    window.initSearch = initSearch;
    window.initCatalog = () => { setupDelegation(); setupVisibility(); };
})();
