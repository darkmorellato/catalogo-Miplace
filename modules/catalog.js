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

    /**
     * Tradução via MiplaceI18n com fallback PT (catálogo permanece PT nos dados).
     * @param {string} key
     * @param {string} fallback
     * @returns {string}
     */
    function t(key, fallback) {
        const value = window.MiplaceI18n?.t(key);
        return value && value !== key ? value : fallback;
    }

    /**
     * @param {string} key
     * @param {string} fallback
     * @param {Record<string, string | number>} params
     * @returns {string}
     */
    function tf(key, fallback, params) {
        let text = t(key, fallback);
        for (const [name, value] of Object.entries(params)) {
            text = text.split(`{${name}}`).join(String(value));
        }
        return text;
    }


    /** @returns {void} */
    function syncFilterUrl() {
        try {
            const url = new URL(window.location.href);
            if (state.currentFilter === 'Todos') url.searchParams.delete('marca');
            else url.searchParams.set('marca', state.currentFilter);
            if (state.currentPriceRange === 'all') url.searchParams.delete('preco');
            else url.searchParams.set('preco', state.currentPriceRange);
            if (state.currentSearch) url.searchParams.set('q', state.currentSearch);
            else url.searchParams.delete('q');
            window.history.replaceState({}, '', url.toString());
        } catch (_e) { /* URL indisponível: filtros seguem em memória */ }
    }

    /** @returns {void} */
    function initFiltersFromUrl() {
        try {
            const params = new URLSearchParams(window.location.search);
            const brand = params.get('marca');
            if (brand && brands.includes(/** @type {CatalogFilter} */ (brand))) {
                state.currentFilter = /** @type {CatalogFilter} */ (brand);
            }
            const preco = params.get('preco');
            if (preco && priceRanges[preco]) state.currentPriceRange = preco;
            const q = params.get('q');
            if (q) {
                const input = document.getElementById('search-input');
                if (input instanceof HTMLInputElement) {
                    input.value = q;
                    state.currentSearch = normalizeSearchText(q);
                    document.getElementById('search-clear')?.classList.remove('hidden');
                    document.getElementById('search-icon')?.classList.add('hidden');
                }
            }
        } catch (_e) { /* sem URL legível: padrões */ }
    }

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
        syncFilterUrl();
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
        syncFilterUrl();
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
        syncFilterUrl();
        renderProducts();
        startGridCarousel();
    }

    /**
     * @param {string} term
     * @returns {string}
     */
    function renderEmptyState(term) {
        const parts = t('catalog.emptyText', 'Não há produtos para {term} no momento.').split('{term}');
        const before = escapeHTML(parts[0] || '');
        const after = escapeHTML(parts.slice(1).join('{term}'));
        return `<div class="col-span-full flex flex-col items-center justify-center py-24 text-center">
            <svg class="mi-icon text-4xl mb-6" style="color:rgba(20,20,20,0.2);" aria-hidden="true"><use href="#mi-search"></use></svg>
            <h3 class="font-serif text-3xl mb-3" style="color:#141414;">${escapeHTML(t('catalog.emptyTitle', 'Nenhum produto encontrado'))}</h3>
            <p class="font-sans text-sm mb-8" style="color:#4a4641;">${before}<strong>${escapeHTML(term)}</strong>${after}</p>
            <button type="button" data-action="reset-search" class="font-sans uppercase tracking-widest text-xs font-bold px-8 py-3 btn-hover-ink-border">
                ${escapeHTML(t('catalog.viewAll', 'Ver todos os produtos'))}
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
            const hasFilter = state.currentSearch.length > 0 || state.currentFilter !== 'Todos' || state.currentPriceRange !== 'all';
            searchCount.textContent = hasFilter
                ? tf(filtered.length !== 1 ? 'catalog.resultsMany' : 'catalog.resultsOne', filtered.length !== 1 ? '{count} resultados encontrados' : '{count} resultado encontrado', { count: filtered.length })
                : '';
        }
        if (filtered.length === 0) {
            const priceSelect = document.getElementById('price-filter');
            const priceLabel = state.currentPriceRange !== 'all' && priceSelect instanceof HTMLSelectElement
                ? (priceSelect.selectedOptions[0]?.textContent?.trim() || state.currentPriceRange)
                : '';
            const emptyTerm = state.currentSearch.length > 0 ? `"${state.currentSearch}"` : (priceLabel || state.currentFilter);
            container.innerHTML = renderEmptyState(emptyTerm);
            return;
        }
        container.innerHTML = filtered.map(/** @param {Product} p, @param {number} index */ (p, index) => {
            const gridClass = 'pb-8';
            const titleSize = 'text-2xl';
            const imgAttrs = `width="800" height="450" loading="${index === 0 ? 'eager' : 'lazy'}"${index === 0 ? ' fetchpriority="high"' : ''} decoding="async"`;
            const imageContent = p.gallery && p.gallery.length > 1
                ? `<img src="${escapeHTML(p.image)}" alt="${escapeHTML(p.name)}" ${imgAttrs} class="w-full h-full object-cover img-zoom transition-opacity duration-500 grid-gallery-img" data-product-id="${p.id}" data-current-idx="0">`
                : (p.image
                    ? `<img src="${escapeHTML(p.image)}" alt="${escapeHTML(p.name)}" ${imgAttrs} class="w-full h-full object-cover img-zoom">`
                    : `<svg class="mi-icon text-5xl img-zoom" style="color:rgba(20,20,20,0.2);" aria-hidden="true"><use href="#mi-mobile"></use></svg>`);
            const microSpecs = p.specs && p.specs.length > 0
                ? p.specs.slice(0, 2).map(/** @param {ProductSpec} s */ s => `${s.label} ${s.value}`).join(' • ')
                : '';
            const wishlistActive = window.MiplaceWishlist?.has(p.id);
            return `
            <div class="${gridClass} group flex flex-col justify-between h-full" data-reveal data-id="${p.id}" style="border-bottom:1px solid rgba(20,20,20,0.2); --reveal-delay: ${(index % 4) * 90}ms;">
                <div>
                    <div class="product-img-wrap w-full aspect-video flex items-center justify-center mb-6 img-zoom-container relative cursor-pointer overflow-hidden" style="background-color:#ebe7dd;" data-open-product="${p.id}">
                        ${p.highlight ? `<span class="absolute top-4 left-4 text-[10px] uppercase tracking-widest px-3 py-1.5" style="background-color:#141414;color:#f5f2ea;z-index:30;">${escapeHTML(t('catalog.highlight', 'Destaque'))}</span>` : ''}
                        <div class="w-full h-full relative reveal-img" style="z-index:0;">${imageContent}</div>
                        <button type="button" data-open-product="${p.id}" aria-label="${escapeHTML(tf('catalog.viewProduct', 'Ver detalhes de {name}', { name: p.name }))}" class="card-open-btn absolute inset-0 w-full h-full" style="z-index:15;background:transparent;border:0;padding:0;cursor:pointer;"><span class="sr-only">${escapeHTML(tf('catalog.viewProduct', 'Ver detalhes de {name}', { name: p.name }))}</span></button>
                        <div class="ver-detalhes-overlay absolute inset-0 flex items-center justify-center" style="pointer-events:none;background-color:rgba(20,20,20,0.32); z-index:20;">
                            <span class="ver-detalhes-label font-sans uppercase tracking-[0.2em] text-xs font-bold px-6 py-3" style="color:#f5f2ea; border:1px solid #f5f2ea; background-color:rgba(20,20,20,0.55);">${escapeHTML(t('catalog.cardDetails', 'Ver Detalhes'))}</span>
                        </div>
                        <button type="button" data-wishlist-toggle="${p.id}" data-wishlist-source="card" data-wishlist-name="${escapeHTML(p.name)}" aria-pressed="${wishlistActive ? 'true' : 'false'}" aria-label="${escapeHTML(tf(wishlistActive ? 'catalog.removeFav' : 'catalog.addFav', wishlistActive ? 'Remover {name} dos favoritos' : 'Adicionar {name} aos favoritos', { name: p.name }))}" class="wishlist-btn ${wishlistActive ? 'is-active' : ''}">
                            <svg class="mi-icon heart-outline" aria-hidden="true"><use href="#mi-heart-regular"></use></svg>
                            <svg class="mi-icon heart-filled" aria-hidden="true"><use href="#mi-heart-solid"></use></svg>
                        </button>
                    </div>
                    <div class="flex justify-between items-end mb-3 pb-2" style="border-bottom:1px solid rgba(20,20,20,0.1);">
                        <span class="font-sans text-[10px] font-bold uppercase tracking-[0.2em]" style="color:#4a4641;">${escapeHTML(p.brand)}</span>
                    </div>
                    <h3 class="font-serif ${titleSize} leading-none tracking-tight mb-2" style="color:#141414;">${escapeHTML(p.name)}</h3>
                    ${microSpecs ? `<p class="font-sans text-[10px] uppercase tracking-[0.15em] truncate" style="color:#675f55;">${escapeHTML(microSpecs)}</p>` : ''}
                </div>
                <div class="mt-6 flex items-end justify-between pt-4" style="border-top:1px solid rgba(20,20,20,0.1);">
                    <div class="font-sans text-sm">
                        ${p.availability === 'on-request'
                            ? `<span class="block text-[10px] uppercase tracking-widest mb-1" style="color:#4a4641;">${escapeHTML(t('catalog.onRequestLabel', 'Consulte a loja'))}</span><span class="font-bold text-xl leading-tight block" style="color:#141414;">${escapeHTML(t('catalog.onRequest', 'Sob Consulta'))}</span>`
                            : typeof p.priceValue === 'number'
                                ? `<span class="block text-[10px] uppercase tracking-widest mb-1" style="color:#4a4641;">${escapeHTML(t('catalog.from', 'A partir de'))}</span><span class="font-bold text-xl leading-tight block" style="color:#141414;">${escapeHTML(window.formatBRL(p.priceValue))}</span>`
                                : `<span class="block text-[10px] uppercase tracking-widest mb-1" style="color:#4a4641;">${escapeHTML(t('catalog.contactUs', 'Entre em Contato'))}</span><span class="font-bold text-xs leading-tight block" style="color:#141414;">${escapeHTML(t('catalog.confirmAvailability', 'Confirmar disponibilidade'))}</span>`
                        }
                    </div>
                    <button type="button" data-open-product="${p.id}" aria-label="${escapeHTML(tf('catalog.viewProduct', 'Ver detalhes de {name}', { name: p.name }))}" class="w-11 h-11 flex items-center justify-center rounded-full transition-all duration-300" style="border:1px solid rgba(20,20,20,0.3); color:#141414;" title="${escapeHTML(tf('catalog.viewProduct', 'Ver detalhes de {name}', { name: p.name }))}">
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
            syncFilterUrl();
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
     * Carrossel do grid desativado (Onda 1/motion): a foto do card fica
     * estática — a exploração da galeria acontece no modal/lightbox.
     * Mantido como no-op porque app.js e os filtros chamam a API.
     * @returns {void}
     */
    function startGridCarousel() {}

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
            btn.setAttribute('aria-label', tf(active ? 'catalog.removeFav' : 'catalog.addFav', active ? 'Remover {name} dos favoritos' : 'Adicionar {name} aos favoritos', { name }));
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
    window.initCatalog = () => {
        initFiltersFromUrl();
        setupDelegation();
        setupVisibility();
        window.addEventListener('miplace:localechange', () => renderProducts());
    };
})();
