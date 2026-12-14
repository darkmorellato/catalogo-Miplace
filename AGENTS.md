# AGENTS.md — Convenções do projeto Miplace Group

> Catálogo digital de smartphones e tablets premium. Stack: **vanilla JS + Tailwind v4 + PWA** (sem framework).
> Este arquivo documenta convenções, comandos e arquitetura para assistentes de IA e contribuidores.

---

## 1. Visão geral

- **Tipo**: Site estático (HTML/CSS/JS puro) hospedado em **Vercel**.
- **Entry point**: `index.html` carrega 6 scripts `<script defer>` em ordem (versão atual `?v=1.2.0`):
  1. `stores.js` — dados das lojas + `STORES` global + schema.org JSON-LD
  2. `modules/ui.js` — utilitários compartilhados: `window.escapeHTML`, `window.trapFocus` (com cleanup), `window.lockBodyScroll`, debounce, áudios, menus, scroll reveal, parallax/tilt
  3. `modules/catalog.js` — filtros, busca, render de produtos, carrossel; usa `window.escapeHTML`
  4. `modules/modal.js` — modal de produto (FLIP morph), lightbox (slides/zoom); usa `window.escapeHTML`, `window.trapFocus`, `window.lockBodyScroll`
  5. `modules/wishlist.js` — store reativo de favoritos com `localStorage`; usa `window.lockBodyScroll`
  6. `app.js` — orquestrador (init, parallax, scroll, ripple, audio, SW, produtos load com retry)
- **Módulo ES adicional**: `modules/three-hero.js` (experiências 3D: photo-slab dos cards + orbe em "A Coleção") é carregado como `<script type="module">` via **import map** (`three` → `vendor/three.module.js`). Roda após `requestIdleCallback`, com gates de `prefers-reduced-motion`, ponteiro fino e WebGL — fallback é o layout estático atual.
- **Dados**: `produtos.json` é a fonte canônica; carregado por `app.js` via `fetch()` com retry exponencial e banner de erro inline. Campo opcional `category` (`'Celular'` implícito | `'Tablet'`) alimenta o chip de filtro "Tablets".
- **Marcas válidas**: `Realme, Honor, Motorola, Redmi, Poco, iPhone, Samsung, Infinix, Tecno` (lista única em `modules/catalog.js`, `types/product.d.ts`, `scripts/validate-products.js` — alterar nos 3 lugares).
- **PWA**: Service Worker (`sw.js`, `BUILD_TIMESTAMP = '1.2.1'`) com cache-first para assets, network-first para `produtos.json` e navegações.
- **Hero**: vídeo institucional local (`videos/hero-1080.mp4`, 1080² h264 ~9,8 MB, sem áudio, autoplay muted loop) exibido em painel cinematográfico sem moldura, com poster `videos/hero-poster-1080.webp`.
- **CSP**: definida via header em `vercel.json` (não usar `<meta>` per spec).
- **Headers de segurança**: HSTS, Permissions-Policy, X-Frame-Options, X-Content-Type-Options, Referrer-Policy.

## 2. Comandos

| Comando                    | O que faz                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `npm run dev`              | Watch do Tailwind (modo desenvolvimento)                                          |
| `npm run build:css`        | Build minificado do Tailwind v4 → `tailwind.css` (via `@tailwindcss/cli`)         |
| `npm run lint`             | ESLint v10 flat config (`eslint.config.js`) em todos JS                           |
| `npm run lint:fix`         | ESLint com `--fix` (auto-correção de warnings triviais)                           |
| `npm run typecheck`        | `tsc --noEmit` em modo **strict** usando `jsconfig.json`                           |
| `npm run validate:products`| Valida schema de `produtos.json` (id, brand, category, image, gallery) + existência dos arquivos de imagem no disco |
| `npm run test:snapshot`    | Roda snapshot test do catálogo (IDs/marcas/whatsapp/gallery/image)                 |
| `npm run build`            | **Pipeline completo**: `validate:products` → `lint:fix` → `typecheck` → `build:css` |
| `npm test`                 | `validate:products` + `test:snapshot`                                             |

> **NÃO** commitar sem antes rodar `npm run build`. O CI deve falhar se typecheck/lint falharem.

## 3. Type safety (TypeScript via JSDoc)

- **Setup**: `jsconfig.json` (não `tsconfig.json`) com `checkJs: true`, `strict: true`, `noImplicitAny: true`.
- **Cobertura**: 100% dos arquivos JS têm `// @ts-check` no topo.
- **Utils compartilhados**: `escapeHTML` e `lockBodyScroll` vivem em `modules/ui.js` como `window.escapeHTML` / `window.lockBodyScroll`. Não duplique localmente.
- **Tipos**: declarados em `types/*.d.ts` como **interfaces globais** (sem `import`/`export` para que sejam ambient).
  - `types/product.d.ts` → `Product`, `ProductSpec`, `ProductHighlight`, `ProductBrand`, `ProductCategory`
  - `types/store.d.ts` → `Store`, `StoreAddress`, `StoreLogo`, `StoresByCity`, etc.
  - `types/dom.d.ts` → `AppState`, `ModalState`, `AudioState`, `ModalDOMRefs`, `CatalogState`, `WishlistAPI`, `Subscriber`, `WishlistDrawerRefs`
  - `types/global.d.ts` → `declare global { interface Window { ... } }` (a única com `export {};`)
- **JSDoc rules**:
  - Toda função pública tem `@param` e `@returns`.
  - Callbacks de eventos tipados: `/** @type {EventListener} */ (function (/** @type {Event} */ _e) { ... })`
  - Casts: `(/** @type {HTMLElement} */ (e.target)).closest(...)` ou atribuir a `const target = /** @type {Element} */ (/** @type {unknown} */ (e.target));`
  - `// @ts-ignore` apenas com comentário explicando (raro, ex: `this` dinâmico em `debounce`).

## 4. Estrutura de arquivos

```
catalogo-Miplace-main/
├── index.html                    # HTML único, scripts com ?v=1.2.0 (cache-bust)
├── app.js                        # Entry: init, parallax, scroll, audio, SW
├── stores.js                     # 4 lojas (Piracicaba/Amparo), STORES global
├── modules/
│   ├── ui.js                     # trapFocus, debounce, trackEvent, playUIClick, menus
│   ├── catalog.js                # Filtros (marcas + Tablets), busca, render, carrossel com IntersectionObserver
│   ├── modal.js                  # Modal, lightbox, contatos (DRY via STORES)
│   ├── wishlist.js               # Store reativo, drawer lateral, import via URL, share
│   └── three-hero.js             # 3D (ES module): photo-slab + orbe editorial
├── vendor/
│   ├── three.module.js           # Three.js r186 minificado (via import map)
│   └── three.core.js             # Core do Three (import relativo do module)
├── types/
│   ├── product.d.ts              # Product, ProductSpec, ProductHighlight, ProductBrand, ProductCategory
│   ├── store.d.ts                # Store, StoreAddress, StoresByCity, etc.
│   ├── dom.d.ts                  # AppState, ModalDOMRefs, WishlistAPI, etc.
│   └── global.d.ts               # declare global { interface Window { ... } }
├── jsconfig.json                 # TS strict para JS
├── eslint.config.js              # ESLint v10 flat config
├── src/input.css                 # CSS fonte (Tailwind v4: @import + @theme + @source)
├── tailwind.css                  # Build output (gerado)
├── produtos.json                 # Fonte canônica de produtos
├── sw.js                         # Service Worker (BUILD_TIMESTAMP)
├── vercel.json                   # CSP, headers de segurança, cache-control
├── scripts/
│   ├── validate-products.js      # Schema validation
│   ├── test-snapshot.js          # Snapshot test (IDs/marcas/categoria)
│   └── convert-webp.js           # PNG/JPG → WebP via sharp
└── package.json
```

## 5. Padrões de código

- **Estilo**: Single quotes, `;` obrigatório, 4 espaços indent.
- **IIFEs**: cada módulo é `(() => { 'use strict'; ... })();`.
- **Event delegation**: nunca `onclick` inline. Usar `addEventListener` no container.
- **Refs DOM**: cachear via `document.getElementById` no init; tipar como `HTMLElement | null` e fazer narrow com `instanceof` ou null-checks.
- **Estado**: objetos mutáveis compartilhados via `window.MiplaceX` para módulos se comunicarem.
- **localStorage**: wrapper com try/catch para Safari Private Mode e quota exceeded.
- **Acessibilidade**: `aria-pressed`, `aria-expanded`, `aria-hidden`, `aria-live`, focus trap, ESC handlers.

## 6. Performance

- **Imagens**: `.webp` preferido, preload da hero (`<link rel="preload">`).
- **Fontes**: Google Fonts com `&subset=latin` e `display=swap`.
- **Carrossel**: usa `IntersectionObserver` + `visibilitychange` para pausar fora da viewport.
- **CSS**: Tailwind purged via `build:css` (apenas classes usadas).
- **Service Worker**: cache-first com versionamento via `BUILD_TIMESTAMP` (atualizar para invalidar).

## 7. Segurança

- **CSP** (em `vercel.json`): `default-src 'self'; script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com; ...`
- **HSTS**: `max-age=63072000; includeSubDomains; preload`
- **Permissions-Policy**: bloqueia camera/mic/geolocation/etc.
- **No inline scripts** exceto o necessário (CSP `'unsafe-inline'` em `script-src`).
- **Headers**: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.

## 8. Workflow de mudanças

1. Editar código (JS/HTML/CSS)
2. `npm run typecheck` → 0 erros
3. `npm run lint` → 0 erros (warnings são tolerados)
4. `npm run validate:products` se tocou em `produtos.json`
5. `npm run build` → pipeline completo
6. Testar em dev (`http-server` ou similar) e fazer hard-refresh para bypassar SW

## 9. Bug fixes históricos

- **app.js:78**: `WeakMap` → `Map` (WeakMap não tem `.clear()`; bug introduzido em refator de performance)
- **sw.js**: bumpado `BUILD_TIMESTAMP` de `'20260328g'` → `'1.1.0'`; `produtos.json` removido de `ASSETS_TO_CACHE` (network-first)
- **index.html**: scripts com `?v=1.1.1` para forçar bypass do SW
- **Removido**: `<meta http-equiv="Content-Security-Policy-Report-Only">` (inválido em meta per spec)
- **v1.2.0**: hero simplificado `<picture>`→`<img webp>` (216 KB → 44 KB); `styles.css` ganhou `?v=` (estava `immutable` sem bust); `convert-webp.js` DIRS corrigidos (minúsculos, batem com o disco); `validate-products` passou a exigir existência dos arquivos de imagem; duplicatas mortas removidas (MP3 `peacefull` + 12 PNGs ≈ 22 MB); `jsconfig.json` perdeu `baseUrl`/`paths` (removidos no TS 7); `.eslintrc.json` legado removido; migração Tailwind v4 (`tailwind.config.js` → `@theme` em `src/input.css`).

## 10. Camada corporativa v2.0.5 (2026-11-07)

- **Posicionamento:** home única corporativa Miplace Group, com a assinatura editorial Miplace Magazine preservada na coleção. Seções: `inicio`, `sobre`, `numeros`, `negocios`, `marcas`, `presenca`, `compromissos`, `carreiras`, `imprensa`, `catalogo`, `contato`.
- **Novos módulos:** `modules/i18n.js` (PT/EN/ES), `modules/corporate.js` (menu, contadores, reveal, acordeões, formulário, capítulos editoriais do Manifesto), `modules/analytics.js` (privacy-first) e `modules/concierge.js` (FAQ local em Shadow DOM).
- **Manifesto editorial:** `#sobre` usa três capítulos com mídia sticky, crossfade e contador; `IntersectionObserver` em `corporate.js`, sem listener de scroll; mobile e reduced motion estáticos.
- **Dados:** `content/company.json` + schema (dados corporativos, lacunas como `null`), `content/concierge-faq.json` e `docs/olimpo/PENDENCIAS.md`.
- **API:** `api/contact.js` (Vercel Node, validação, honeypot, rate limit, Resend opcional). Contrato em `docs/olimpo/API_CONTATO.md`.
- **PWA:** `sw.js` com `BUILD_TIMESTAMP`, precache versionado e CSS fora do cache do worker; `offline.html` autocontido.
- **Segurança:** CSP/headers em `vercel.json`, `.vercelignore` para não publicar docs/scripts de desenvolvimento.
- **Docs:** briefing, requisitos, arquitetura, design system, dados, QA, segurança, infra, DevOps, IA e plano em `docs/olimpo/`.
- **Comandos:** `npm run build`, `npm test`, `npm run test:site`, `npm run dev`.
- **Regra de release:** subir `package.json`, `?v=` dos assets e `BUILD_TIMESTAMP` do `sw.js` no mesmo commit.

## 11. Scroll global v2.0.7 (2026-11-08)

- **Motor:** `modules/scroll.js` usa um único listener de `scroll` com `requestAnimationFrame` e grava `--p`/`--pe` em `[data-scroll]`; `IntersectionObserver` limita o cálculo às seções próximas.
- **Modos:** `hero` (saída do topo), `pin` (progresso interno do Manifesto) e `cover` (cobertura das demais seções e do rodapé).
- **Camadas:** títulos/réguas, linha de progresso do Manifesto, régua de Números, watermarks em Negócios/Presença e rodapé. O conteúdo continua one-shot; só a decoração reverte ao subir.
- **Sem objeto 3D:** o prisma do Hero e de Compromissos foi removido na v2.0.7 a pedido do usuário.
- **Fallback:** watermarks ocultos abaixo de 640px; `prefers-reduced-motion` desliga os transforms e mantém o conteúdo legível.
- **Release:** `modules/scroll.js` entrou no precache do `sw.js`; assets em `?v=2.0.7`.

## 12. Áudio de fundo v2.0.10 (2026-11-08)

- **Gestos:** o primeiro clique em qualquer área da página inicia a música; depois disso, clicar fora não pausa nem reinicia. A pausa é feita apenas em `#audio-control`; o primeiro clique no botão também toca e o segundo pausa.
- **Fonte:** `audio/peaceful-days.mp3` em 128 kbps (2,6 MB) como principal e o MP3 original em 320 kbps como fallback.
- **Carregamento:** `preload="none"` por padrão; o arquivo é aquecido em `pointerenter`/`focus` e o botão mostra spinner com `aria-busy` enquanto `play()` resolve.
- **Volume:** fade de entrada até `0.07`; pausa com fade curto.

## 13. Contato v2.0.9 (2026-11-08)

- **Caminho principal:** `POST /api/contact` na Vercel, com Resend e as variáveis `RESEND_API_KEY`/`CONTACT_FROM_EMAIL`.
- **Fallback:** se a API retornar 404, 502 ou 503, ou falhar por rede, `modules/corporate.js` envia por `https://formsubmit.co/ajax/contasgeraljack@gmail.com`.
- **Ativação:** o FormSubmit foi ativado no e-mail de destino e testado em produção em 2026-11-08.
- **CSP:** `connect-src` inclui `https://formsubmit.co`; a política de privacidade registra o operador de contingência.
- **Teste local:** funciona em servidor estático porque o fallback é chamado direto pelo navegador.
- **Validação:** o campo Mensagem tem `minlength="10"`; o Telefone usa máscara `(19) 98935-4849` e exige 11 dígitos; o E-mail usa regex estrita e bloqueia domínios de exemplo/descartáveis, com a mesma regra no front-end e na API.
- **Limite:** 20 requisições por IP a cada 10 minutos; o front-end exibe a mensagem real do 429 e não chama o fallback nesse caso.

## 14. Catálogo v2.1.0 (2026-11-08)

- **Novo produto:** Honor Play 20A (id 31), R$ 1.599, specs do GSMArena e quatro imagens em `honor/play20a-1..4.webp`.
- **Ordenação:** marcas em ordem alfabética e, dentro de cada marca, modelos em ordem alfabética; filtros de marca na mesma ordem. O primeiro card continua sendo o destaque visual; o selo `highlight` não altera mais a posição.
- **Contagem:** 28 produtos e 9 marcas; snapshot e testes atualizados.

## 15. Consolidação v2.2.0 (2026-12-13)

- **Limpeza:** removidos `modules/three-hero.js` + `vendor/three*` (não eram carregados), `setupCountUp` morto, `injectSchemaOrg` duplicado e o stub `trackEvent` de `ui.js` (vale o de `analytics.js`). MP3 raiz renomeado para `audio/peaceful-days-320.mp3`. Dependências `three`/`@types/three` removidas.
- **Catálogo:** removidos os ids 3, 4, 5, 6, 10, 17 e 23 (com suas imagens); adicionados Moto G37 5G (id 32, R$ 1.699) e Moto G47 5G (id 33, R$ 2.199) com fotos oficiais; preços "a partir de" ajustados pela tabela do cliente (ex.: Spark Go 3 → R$ 1.000, Poco X8 Pro → R$ 3.700). Total: **23 produtos, 8 marcas no catálogo** (Infinix segue marca válida no validador, sem modelo no momento).
- **Modelo de preço:** `price`/`specialPrice` (string) **removidos** — agora `priceValue` (inteiro em BRL) + `availability` (`available` implícito | `on-request`, ids 2, 21 e 22 exibem “Consulte a loja / Sob Consulta”). Formatação via `window.formatBRL` em `modules/ui.js`. O validador rejeita os campos legados, slug inválido/duplicado e imagem > 350 KB (`npm run optimize:images` redimensiona para 1600w/q80; reduziu ~12,7 MB).
- **Deep link:** todo produto tem `slug`; abrir o modal grava `#produto-<slug>` (pushState), voltar fecha, compartilhar usa a URL. `window.openProductBySlug`/`initProductRoute` em `modules/modal.js`.
- **Filtros/busca:** busca sem acentos e por tokens; filtro de faixa de preço (`#price-filter`) em `modules/catalog.js`; carrossel pausa em hover/foco e sob `prefers-reduced-motion`.
- **SEO:** `npm run generate:schema` (no `build`) injeta JSON-LD `ItemList`/`Product`/`Offer` no bloco `#product-schema`; `og:image` 1200×630 em `favicon_io/og-1200x630.jpg`.
- **Qualidade:** `npm run check:consistency` (versão única `?v=`/`ASSET_VERSION`, contagem em `company.json`, marcas catalog ⊆ allowlist) e `npm run test:api` (handler de contato sem rede) entram em `npm test`. O `build` agora usa `lint` (não `lint:fix`, que mutava o código no CI).
- **Release:** versão 2.2.0 em `package.json`/assets/`ASSET_VERSION`; `BUILD_TIMESTAMP` do SW atualizado no mesmo commit, conforme a regra da §10.
- **Áudio:** mantido o comportamento da §12 por decisão do cliente (primeiro clique liga; só o botão pausa).

## 16. Fotos G37/G47 v2.2.1 (2026-12-13)

- **Fonte:** fichas conferidas no GSMArena (G37 id 14646, G47 id 14645) e renders oficiais da Motorola (PDP) em todas as cores.
- **Galerias:** 4 fotos 1920×1080 por modelo em `motorola/g37-1..4.webp` e `motorola/g47-1..4.webp` — hero em estúdio clean, linha de cores, cor alternativa e composição inclinada, no mesmo padrão visual das demais galerias. Arquivos leves (26–77 KB), dentro do orçamento de 350 KB do validador.
- **Release:** bump 2.2.1 (`package.json`, `?v=`, `ASSET_VERSION` e `BUILD_TIMESTAMP` do SW) para invalidar o cache immutable das imagens refeitas.

## 17. Performance v2.3.0 — Fase 2 (2026-12-13)

- **Ícones:** Font Awesome aposentado. Os 21 símbolos usados vivem num sprite SVG inline no fim do `index.html` (`#mi-*`, paths FA Free 6.4.0 CC BY 4.0); todo `<i class="fa-…">` virou `<svg class="mi-icon …"><use href="#mi-…"/></svg>` (CSS em `styles.css`: `.mi-icon`, `.mi-icon--spin`). Trocas dinâmicas (áudio play/pause/spinner, check do compartilhar) atualizam o `href` do `<use>`.
- **Fontes:** DM Sans (400/500/700) e Playfair Display (400/600/700/800 + ital 400/600) hospedadas em `fonts/*.woff2` (subset latin, `font-display: swap`, `@font-face` no topo do `styles.css`). Nenhuma requisição a Google Fonts/cdnjs; CSP em `vercel.json` sem esses hosts e regra de cache immutable para `/fonts/(.*)`.
- **Hero:** `videos/hero-720.mp4` (720², 4,0 MB) como primeira `<source media="(max-width: 768px)">`; `setupHeroVideo()` em `app.js` pausa fora da aba e não autoplay com reduced-motion/Save-Data.
- **Scroll único:** `modules/scroll.js` expõe `window.MiplaceScroll.subscribe(fn)`/`get()` com `{scrollY, progress}` no mesmo rAF dos `[data-scroll]`; consumidores migrados: `app.js` (progresso/back-to-top, rect do parallax, invalidação dos links magnéticos), `modules/ui.js` (parallax dos cards) e `modules/corporate.js` (header sticky). Fallbacks com listener próprio permanecem se o módulo não carregar.
- **Decisões adiadas:** estilos inline dos templates JS (75×) seguem como estão — migração para classes é pré-requisito da Fase 4 (tirar `'unsafe-inline'` de `style-src`); minificação de JS não entrou (comprimir no repo destruiria a legibilidade das fontes e a Vercel já comprime as respostas).
- **Release:** bump 2.3.0 (`package.json`, `?v=`, `ASSET_VERSION`, `BUILD_TIMESTAMP`).

## 18. Qualidade v2.3.1 — Fase 3 (2026-12-13)

- **E2E:** Playwright (`playwright.config.js`, `tests/e2e/`, servidor estático local) com 13 testes: filtros de marca/preço, busca sem acentos, modal por teclado + hash + compartilhar (clipboard), deep link, wishlist completa e importação por URL, troca de idioma, máscara/validação do formulário, sanitização de PII do `analytics.js` e intent do `concierge.js` via contexto real do browser. `npm run test:e2e`; no CI após `npm ci` com `npx playwright install --with-deps chromium`.
- **Axe:** home, modal aberto e drawer aberto sem violações críticas/sérias. Achados corrigidos na origem: `inert` em `#mobile-menu`/`#wishlist-drawer` fechados, contraste de `.exp-index` (dourado), `.commitments-*` e `.footer-col h3`, `aria-label` dos links de loja com o texto visível, `<h4>→<h3>` no nome do produto, `role="listitem"` na wishlist e `role="region"` na barra utilitária.
- **Release:** bump 2.3.1 (correções mexeram em CSS/JS/HTML com cache immutable).

## 19. Migração Cloudflare v2.4.0 — Fase 4 (2026-12-13)

- **Domínio:** `miplace.ind.br` (canônico em tudo: canonical/OG/schema/sitemap/robots/test-site). O antigo `miplacemagazine.com.br` foi substituído no código.
- **Hosts:** saiu a Vercel (`vercel.json`/`.vercelignore` removidos). Agora **Cloudflare Pages**: build `npm run build:pages` → `scripts/build-dist.js` monta `dist/` (allowlist ~39 MB) com `_headers` (CSP/cache/segurança equivalentes) e a API em `functions/api/contact.js` (Pages Function, ESM, env via `context.env`). `wrangler.toml` define `pages_build_output_dir = "dist"` e as vars `CONTACT_TO_EMAIL`/`CONTACT_FROM_EMAIL`; o segredo `RESEND_API_KEY` vai no painel.
- **E-mail:** recebimento segue no **Zoho Mail** (MX/SPF/DKIM atuais recriados na zona Cloudflare — **não** usar Email Routing, que exige MX exclusivo). Envio do formulário pelo **Resend** com domínio verificado (`send.miplace.ind.br` MX/SPF + DKIM `resend._domainkey`) e remetente `miplace@miplace.ind.br`; destino é a caixa Zoho. Fallback FormSubmit **removido** do front (`modules/corporate.js`) e da CSP (`connect-src 'self'`); em erro, a UI oferece WhatsApp/e-mail direto.
- **Testes:** `scripts/test-api.mjs` exercita a Function com `Request`/`Response` (mesmos 10 casos). `lint` inclui `functions/` (bloco ESM no `eslint.config.js`).
- **Release:** bump 2.4.0. Pendência operacional (painel, uma vez só): zona no Cloudflare (NS no Registro.br), registros Zoho+Resend, projeto Pages conectado ao Git com build `npm run build:pages` e secret `RESEND_API_KEY`.

## 20. Design Onda 1 v2.5.0 (2026-12-13)

- **Base:** auditoria de 4 especialistas (design, UX, motion, frontend) — decisões do dono: **sem** parcela no card/modal, **áudio mantido**, **ordem da home mantida**, fotos reais via Instagram das lojas.
- **Motion:** tokens `--ease-out/inout/in` + `--dur-*` no `:root` de `styles.css` (easings literais substituídos); reveal de card curto e sem blur/rotate; removidos do grid tilt/specular/shimmer/parallax/Ken Burns e o carrossel (`startGridCarousel` virou no-op — galeria só no modal); hero sem drift/scroll-zoom/parallax de mouse; `#page-fade` 0,3s; progresso por `scaleX`; contadores não animam alvos ≤9; manifesto empilha frames em reduced-motion (`.exp-static`).
- **Visual/UX:** piso de microtipografia 12px (eyebrow/nav/filtros/stats/labels), `.display` com teto 64px e `display--small` em Carreiras/Imprensa, itálico em “global./local.” do hero (`splitHeroTitle`), hero-metrics removido (duplicava `#numeros`), CTA primário do hero = Coleção, “Coleção” em 2º na nav (desktop/mobile), CTA “Contato” duplicado do header removido, alvos ≥44px (coração, seta, fechar, idioma), grão de papel abaixo do header/modal (`z-index:40`), card sem “Ref.” e sem destaque arbitrário por ordem alfabética, micro-spec com label+valor, preço em `text-xl`.
- **Fotos/horários:** `lojas/*.webp` do Instagram oficial — manifesto (curadoria/acesso/proximidade) e foto por loja nos cards de Presença; handles corrigidos (`@miplacecelularprime`, `@miplace.lojadecelular`); `Store.hours` (seg–sex 9–18h; sáb Piracicaba 9–14h, Amparo 9–16h) exibido nos cards e respondido pelo concierge (JSON + fallback).
- **Conversão:** WhatsApp unificado via `window.waLink` (ui.js) com texto por contexto (lojas, modal com preço+link `#produto-<slug>`, drawer “Enviar lista para a loja”); painel da 1ª cidade aberto no modal e contato logo após o preço; foco inicial no fechar; filtros `?marca=&preco=&q=` sincronizados/restauráveis com contagem visível e estado vazio pela combinação; formulário aceita fixo `(19) 3333-4444` (front+API); i18n dos textos dinâmicos de catálogo/modal/wishlist com re-render em `miplace:localechange`.
- **v2.5.1 (revertido pelo dono):** as fotos do Instagram não agradaram. `lojas/` e `Store.photo` foram removidos; o manifesto usa `honor/magic8lite-3`, `motorola/g06-3` e `honor/x7d-1`. Não reintroduzir fotos de redes sociais sem aprovação prévia do dono.
- **Testes:** 14 E2E (novo: filtros via URL) + axe zerado também com drawer aberto. **Release:** bump 2.5.0.
- **Próximas ondas (conselho):** rede de screenshots → tokens únicos (`design/tokens.css` importado) → inline→classes/componentes → PDP do modal e reordenação da home → direção de arte fotográfica dos produtos. Depende de decisões/ativos do dono (fotos de pessoas/lojas melhores, fórmula de parcela se um dia quiser exibir).

## 21. Hotfix v2.5.2 (2026-12-13)

- **Bug:** um bloco `prefers-reduced-motion` forçava `translateX(0)` na gaveta de favoritos; com movimento reduzido ela ficava aberta e `inert` por cima do site. Em reduced-motion só se remove `transition`/`animation` — nunca o `transform` que define o estado fechado.
- **CI:** `test:e2e`/`test:visual` geram o `tailwind.css` antes (`pre*`), pois ele não é versionado.
- **Regressão visual (local):** `npm run test:visual -- --update-snapshots` antes de mexer em CSS e `npm run test:visual` depois; tolerância zero.

## 22. Onda 2, base v2.6.0 (2026-12-13)

- **Tokens:** `design/tokens.css` é a fonte única (importado por `src/input.css`). Cor nova entra no `@theme` dele; transparência usa `rgb(var(--ink-rgb) / a)`; utilitários (`text-ink`, `bg-paper-2`, `border-ink/20`) saem dos mesmos valores.
- **Sem `style=""`:** HTML e templates JS usam classes (o `check-consistency` falha se voltar). Valores que o JS calcula continuam via CSSOM (`el.style.*`). Painéis de contato do modal alternam `hidden`/`flex`.
- **Falta para CSP sem `'unsafe-inline'` em `style-src`:** blocos `<style>` das páginas legais/`offline.html` e o do concierge.
- **Modal (revertido pelo dono):** o bloco de compra fica **depois da ficha técnica** e os painéis de loja começam **fechados**. Não mover para junto do preço nem abrir por padrão sem aprovação: o painel abre para cima e fica cortado.
- **Redesenho do modal recusado (2026-12-13):** o dono viu a proposta de página de produto (palco de fotos com miniaturas, quadros de resumo, ficha em linhas, rolagem única) e preferiu o modal atual. Não propor de novo sem ele pedir.

## 23. Cloudflare Workers v2.6.0 (2026-12-13)

- **Substitui o plano de Pages (§19):** o painel criou um **Worker**. `worker.js` atende `/api/contact` (handler em `functions/api/contact.js`) e o resto vem de `dist/` via assets, com `_headers`.
- **Deploy:** push na `main`; `wrangler.toml` roda `build:pages` antes e declara os domínios `miplace.ind.br` e `www`. Só o segredo `RESEND_API_KEY` é configurado no painel.
- **Pré-cache:** `build-dist.js` falha se algum item de `PRECACHE_URLS` ficar fora de `dist/` (o `content/concierge-faq.json` estava fora). O Worker redireciona `*.html`; o SW regrava respostas redirecionadas.
- **Testar local:** `wrangler dev --local-protocol https` (o CSP força HTTPS fora de localhost, e o SW não registra em localhost).

## 24. Endereço antigo e e-mail do formulário (2026-12-13)

- **Vercel:** `catalogo-miplace.vercel.app` só redireciona (308) para `miplace.ind.br` via `vercel.json`; `vercel-redirect/sw.js` desativa o service worker de quem visitou o site antigo. **Não excluir o projeto na Vercel**, senão o link antigo morre. Não publicar o site lá.
- **E-mail:** assunto com o rótulo em português e data no horário de Brasília (`functions/api/contact.js`).

## 25. Áudio e mídia v2.6.1 (2026-12-13)

- **Música muda desde a v2.3.0:** `setupAudio` exigia `HTMLElement` e o ícone virou `<svg>`. Ao checar ícones, usar `Element`. Há teste E2E do áudio.
- **Range:** os assets do Workers ignoram `Range`; `worker.js` responde 206 para `/audio/*` e `/videos/*`. `run_worker_first` precisa listar **todas** as rotas do Worker, inclusive `/api/*`.
