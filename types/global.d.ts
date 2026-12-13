// ============================================================
// types/global.d.ts
// Augmentations de Window com APIs expostas pelos módulos
// Arquivo de módulo (export vazio) para poder usar declare global
// ============================================================

export {};

declare global {
  interface Window {
    MiplaceState: AppState;
    MiplaceProducts: Product[];
    STORES: Store[];
    MiplaceWishlist: WishlistAPI;
    MiplaceCatalog: { getStore: () => CatalogState; brands: CatalogFilter[] };
    MiplaceI18n: {
      getLocale: () => string;
      setLocale: (locale: string) => void;
      t: (key: string) => string;
      apply: () => void;
    };
    MiplaceAnalytics?: {
      track: (name: string, props?: Record<string, unknown>) => boolean;
      page: (section: string) => boolean;
    };
    refreshCorporateReveal?: () => void;
    MiplaceScroll?: {
      subscribe: (fn: (state: { scrollY: number; progress: number }) => void) => () => void;
      get: () => { scrollY: number; progress: number };
    };

    initScrollReveal: () => void;
    initRevealIn: (container: ParentNode) => void;
    initCardEffects: (container: ParentNode) => void;
    initSearch: () => void;
    initModal: () => void;
    initCatalog: () => void;
    renderFilters: () => void;
    renderProducts: () => void;
    startGridCarousel: () => void;
    setFilter: (brand: string) => void;
    setPriceRange: (range: string) => void;
    clearSearch: () => void;
    openProductBySlug: (slug: string) => boolean;
    trapFocus: (el: Element) => () => void;
    escapeHTML: (str: unknown) => string;
    waLink: (phone: string, message?: string) => string;
    formatBRL: (value: number) => string;
    lockBodyScroll: () => () => void;
    debounce: <F extends (...args: any[]) => any>(fn: F, delay: number) => (...args: Parameters<F>) => void;
    trackEvent: (name: string, params?: Record<string, any>) => void;
    playUIClick: () => void;
    toggleMobileMenu: () => void;
    closeMobileMenu: () => void;
    toggleContato: () => void;
    openModal: (id: number, sourceImg?: HTMLImageElement | null, options?: { pushHash?: boolean }) => void;
    closeModal: () => void;
    initProductRoute: () => void;
    openLightbox: (src: string, idx?: number) => void;
    lightboxNavigate: (dir: number) => void;
    closeLightbox: () => void;
    renderContactDropdown: (id: string) => void;
    renderContactLinks: (id: string) => void;
    renderStoreCards: (id: string) => void;
  }
}
