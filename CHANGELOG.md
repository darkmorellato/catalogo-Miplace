# Changelog

Todas as mudanças relevantes deste site são registradas aqui. O formato segue, como referência, o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); o versionamento segue SemVer.

> Registro da versão 2.5.0 integrada em 2026-12-13. Os itens de publicação dependem das pendências listadas em `docs/olimpo/PENDENCIAS.md`.

## [2.5.1] - 2026-12-13

### Revertido

- Fotos do Instagram (manifesto e cards das lojas) removidas a pedido do dono: o manifesto volta aos renders de produto anteriores e os cards de Presença voltam a exibir só o logo. Horários e handles corrigidos foram mantidos.

## [2.5.0] - 2026-12-13

### Adicionado

- Onda 1 do redesign (conselho de especialistas de design/UX/motion/frontend): tokens de movimento (`--ease-*`/`--dur-*`), cards do catálogo acalmados (sem tilt/parallax/shimmer/carrossel no grid), reveal curto sem blur, microtipografia com piso de 12px, itálico editorial no título do hero, escala de títulos diferenciada, CTAs do hero invertidos (coleção primeiro), "Coleção" em 2º na navegação, header sem CTA duplicado.
- Fotos reais das lojas vindas do Instagram oficial (manifesto + cards das 4 lojas) e horários publicados (seg–sex 9h–18h; sáb Piracicaba 9h–14h, Amparo 9h–16h) nos cards, no concierge e no `stores.js`.
- Filtros do catálogo na URL (`?marca=&preco=&q=`, compartilháveis e restauráveis), contagem de resultados ao filtrar, drawer de favoritos com botão de item acessível e **enviar lista para a loja no WhatsApp**, i18n dos textos dinâmicos (catálogo/modal/wishlist), telefone fixo aceito no formulário, mensagem do modal com preço+link do produto e painel da primeira cidade aberto por padrão.

### Corrigido

- Handles do Instagram: XV Prime = `@miplacecelularprime`, Honor = `@miplace.lojadecelular` (site, schema e dados).
- Manifesto em `prefers-reduced-motion` empilha os 3 frames (antes 2 ficavam invisíveis); barra de progresso usa `scaleX` (sem layout por frame); drawer com landmarks/roles válidos no axe (zerado também aberto).

## [2.4.0] - 2026-12-13

### Alterado

- Fase 4 (segurança/plataforma): migração Vercel → **Cloudflare Pages** no domínio `miplace.ind.br` — API de contato portada para Pages Function (`functions/api/contact.js`), headers/CSP/cache em `_headers`, build `npm run build:pages` gerando `dist/` por allowlist. Domínio canônico trocado em todo o site.
- Fallback FormSubmit removido (front e CSP); envio exclusivamente pela API própria com Resend (`tests/test-api.mjs` cobre a Function). E-mails oficiais passam a `contato@miplace.ind.br` (Zoho).

### Removido

- `vercel.json`, `.vercelignore` e `api/contact.js` (Node/Vercel).

## [2.3.1] - 2026-12-13

### Adicionado

- Fase 3 (qualidade): suíte E2E com Playwright (`npm run test:e2e`, 13 testes) cobrindo filtros/busca do catálogo, modal por teclado e deep link, compartilhar, wishlist (card, drawer, importação), i18n, formulário, sanitização do analytics, matching do concierge e auditorias axe — roda no CI com Chromium.

### Corrigido

- Acessibilidade a partir dos achados do axe: `inert` no menu mobile e no drawer fechados (eram `aria-hidden` com foco), contraste AA nos índices do manifesto, textos de Compromissos e títulos do rodapé, `aria-label` dos links de lojas incluindo o texto visível, nome do produto do card como `<h3>`, `role="listitem"` nos itens da wishlist e landmark na barra utilitária.

## [2.3.0] - 2026-12-13

### Alterado

- Fase 2 (performance): Font Awesome via CDN substituído por sprite SVG inline (21 símbolos) e Google Fonts hospedado localmente (`fonts/*.woff2`, subsets latin) — nenhuma requisição externa de CSS/fontes; CSP sem `fonts.googleapis.com`/`cdnjs.cloudflare.com`.
- Hero com fonte 720p no mobile (`videos/hero-720.mp4`, 9,8 MB → 4,0 MB), pausa fora da aba e sem autoplay com `prefers-reduced-motion`/`Save-Data`.
- Listeners de scroll consolidados no motor de `modules/scroll.js` (`window.MiplaceScroll.subscribe`): header sticky, barra de progresso, parallax, links magnéticos e cards consomem um único listener+rAF (fallbacks mantidos).

### Removido

- Links/preconnects para `cdnjs.cloudflare.com`, `fonts.googleapis.com` e `fonts.gstatic.com` nas 4 páginas.

## [2.2.2] - 2026-12-13

### Alterado

- REALME P4 POWER e POCO X8 PRO MAX passam a `availability: on-request`: no lugar do preço, o catálogo exibe “Consulte a loja / Sob Consulta” (mesmo padrão da linha iPhone).

## [2.2.1] - 2026-12-13

### Alterado

- Galerias do Moto G37 5G e Moto G47 5G refeitas com 4 fotos em 1920×1080 no padrão clean de estúdio dos demais modelos (hero, linha de cores, cor alternativa e composição inclinada), a partir dos renders oficiais da Motorola conferidos no GSMArena.
- Ficha do Moto G47 alinhada ao GSMArena (tela 6,67" LCD 120 Hz HD+ 720×1604, câmera 108 MP + macro 2 MP).

## [2.2.0] - 2026-12-13

### Adicionado

- Moto G37 5G (id 32) a partir de R$ 1.699 e Moto G47 5G (id 33) a partir de R$ 2.199, com especificações oficiais da Motorola e fotos oficiais dos produtos.
- Filtro por faixa de preço no catálogo e busca sem acentos, por tokens.
- Link direto por produto (`#produto-<slug>`) com botão compartilhar no modal; voltar fecha o modal e o foco retorna ao card.
- JSON-LD `ItemList`/`Product`/`Offer` gerado de `produtos.json` no build (`npm run generate:schema`) e imagem social `og:image` 1200×630.
- Testes da API de contato (`npm run test:api`) e checagem de consistência de versão/contagens (`npm run check:consistency`).

### Alterado

- Preços "a partir de" ajustados pela tabela do cliente (ex.: Tecno Spark Go 3 → R$ 1.000; Poco X8 Pro → R$ 3.700; Samsung A07 → R$ 1.599).
- Modelo de preço migrado de strings (`price`/`specialPrice`) para `priceValue` (BRL inteiro) + `availability`; imagens de produto otimizadas para até 1600 px (≈12,7 MB economizados).
- Áudio de fundo mantido conforme decisão do cliente; MP3 de fallback renomeado para `audio/peaceful-days-320.mp3`.

### Removido

- Produtos REALME C71, REALME C85, REALME C85 PRO, REALME NOTE 70, MAGIC 7 LITE 5G, EDGE 60 5G FUSION e INFINIX SMART 20 4G (com suas imagens). Catálogo com 23 produtos de 8 marcas.
- Experiência 3D não carregada (`modules/three-hero.js`, `vendor/three*` e dependências `three`/`@types/three`) e código morto (`setupCountUp`, `injectSchemaOrg`, stub `trackEvent`).

## [2.1.0] - 2026-11-08

### Adicionado

- Honor Play 20A (id 31), a partir de R$ 1.599, com dados do GSMArena: tela de 6,9" HD+ 90 Hz, Helio G81, 4 GB RAM, 64/128 GB com microSD, câmera principal de 13 MP, frontal de 5 MP, bateria de 6.000 mAh com 15 W, display traseiro, Android 15/MagicOS 9 e 4G LTE.
- Galeria do Play 20A com quatro imagens em `honor/play20a-1.webp` a `play20a-4.webp`.

### Alterado

- Catálogo ordenado por marca em ordem alfabética e, dentro de cada marca, por modelo; os filtros de marca seguem a mesma ordem.
- Contagens atualizadas de 27 para 28 produtos na home, no concierge, no README e na documentação.
- Versão dos assets para `?v=2.1.0`, `package.json` para `2.1.0` e `BUILD_TIMESTAMP` para `2026-11-08.16`.

## [2.0.13] - 2026-11-08

### Corrigido

- O erro `429 RATE_LIMITED` agora aparece com a mensagem real (“Muitas tentativas. Aguarde alguns minutos e tente novamente.”), em vez do aviso genérico de falha.
- Limite de envio elevado de 5 para 20 requisições por IP a cada 10 minutos, reduzindo bloqueios durante testes e retentativas legítimas.

### Alterado

- Versão dos assets para `?v=2.0.13`, `package.json` para `2.0.13` e `BUILD_TIMESTAMP` para `2026-11-08.15`.

## [2.0.12] - 2026-11-08

### Adicionado

- Máscara de telefone no padrão brasileiro `(19) 98935-4849`, com DDD de 2 dígitos e 9 dígitos no número; colagens com `+55` são normalizadas.
- Validação de e-mail mais rígida, bloqueando domínios reservados (`example`, `test`, `teste`, `invalid`, `localhost`) e descartáveis comuns (`mailinator`, `yopmail`, `tempmail` etc.).
- A mesma validação de e-mail foi espelhada no front-end para proteger o fallback quando a API não está rodando.

### Alterado

- O campo Telefone exige 11 dígitos, DDD entre 11 e 99 e número iniciado por 9; a API valida o mesmo formato.
- Versão dos assets para `?v=2.0.12`, `package.json` para `2.0.12` e `BUILD_TIMESTAMP` para `2026-11-08.14`.

## [2.0.11] - 2026-11-08

### Corrigido

- O formulário agora mostra a mensagem real de validação da API em vez do erro genérico “Não foi possível enviar agora”.
- O campo Mensagem ganhou `minlength="10"`, alinhado à regra da API; textos curtos são bloqueados pelo navegador antes do envio.
- O aviso de fallback com e-mail/WhatsApp só aparece quando o envio realmente falha.
- FormSubmit ativado e testado em produção; mensagens válidas chegam a `contasgeraljack@gmail.com`.

### Alterado

- Versão dos assets para `?v=2.0.11`, `package.json` para `2.0.11` e `BUILD_TIMESTAMP` para `2026-11-08.13`.

## [2.0.10] - 2026-11-08

### Alterado

- Áudio volta a iniciar no primeiro clique em qualquer área da página, a pedido do usuário.
- Depois de iniciado, clicar fora do botão não pausa nem reinicia; a pausa acontece apenas no botão de música.
- O primeiro clique no próprio botão continua tocando, e o segundo pausa.
- Versão dos assets para `?v=2.0.10`, `package.json` para `2.0.10` e `BUILD_TIMESTAMP` para `2026-11-08.12`.

## [2.0.9] - 2026-11-08

### Corrigido

- Formulário de contato com fallback de envio: se a API `/api/contact` não estiver disponível (404), não estiver configurada (503) ou o Resend falhar (502), o navegador envia a mensagem pelo FormSubmit para `contasgeraljack@gmail.com`.
- O formulário volta a funcionar em servidor estático local e em qualquer host sem a função serverless, sem perder o caminho principal por Resend na Vercel.

### Alterado

- CSP libera `connect-src https://formsubmit.co` para o fallback.
- Política de privacidade registra o FormSubmit como operador de contingência do formulário.
- Versão dos assets para `?v=2.0.9`, `package.json` para `2.0.9` e `BUILD_TIMESTAMP` para `2026-11-08.11`.

### Nota de ativação

- O primeiro envio pelo FormSubmit exige uma ativação única no e-mail de destino; o link foi solicitado em 2026-11-08.

## [2.0.8] - 2026-11-08

### Corrigido

- O botão de música agora é o único gatilho de reprodução: o primeiro clique toca e o segundo pausa. O autoplay no primeiro clique em qualquer área da página foi removido, pois fazia o botão pausar uma trilha já iniciada.
- O botão mostra estado de carregamento com spinner e `aria-busy` enquanto o áudio é liberado pelo navegador.

### Alterado

- A trilha passou a usar `audio/peaceful-days.mp3` em 128 kbps (2,6 MB) como fonte principal, com o arquivo original em 320 kbps como fallback.
- O áudio é pré-carregado ao passar o mouse ou focar o botão, sem tocar antes do clique.
- Manifesto: o capítulo 02 (Acesso) passa a usar a foto 3 do Moto G06 (`motorola/g06-3.webp`) e o capítulo 03 (Proximidade) usa a foto 1 do Magic 7 Lite (`honor/magic7lite-1.webp`), a pedido do usuário.
- Versão dos assets para `?v=2.0.8`, `package.json` para `2.0.8` e `BUILD_TIMESTAMP` para `2026-11-08.10`.

## [2.0.7] - 2026-11-08

### Removido

- Objeto 3D facetado do Hero e de Compromissos, a pedido do usuário; markup do prisma, `symbol` SVG, estilos e referências de movimento foram eliminados.
- O restante do scroll editorial reversível foi preservado: título do Hero, réguas e títulos de seção, linha de progresso do Manifesto, régua de Números, watermarks e rodapé.

### Alterado

- Versão dos assets para `?v=2.0.7`, `package.json` para `2.0.7` e `BUILD_TIMESTAMP` para `2026-11-08.9`.

## [2.0.6] - 2026-11-08

### Adicionado

- Scroll cinematográfico global e reversível com `modules/scroll.js`: `--p` para os modos `hero`, `pin` e `cover` e `--pe` para a entrada de cada seção, atualizados por um único listener com `requestAnimationFrame`.
- Prisma facetado em CSS/SVG no Hero e em Compromissos, com rotação ligada ao progresso do scroll; escondido no mobile e em `prefers-reduced-motion`.
- Títulos e réguas de seção com assentamento curto, linha de progresso na mídia do Manifesto, régua na faixa de Números e watermarks editoriais em Negócios e Presença.
- O capítulo 01 do Manifesto volta a ser ativado quando a introdução da seção retorna à faixa central.

### Alterado

- O conteúdo mantém a revelação one-shot; apenas as camadas decorativas revertem ao subir.
- `IntersectionObserver` limita o cálculo de scroll às seções próximas, reduzindo leituras de layout.
- Versão dos assets para `?v=2.0.6`, `package.json` para `2.0.6` e `BUILD_TIMESTAMP` para `2026-11-08.8`.

### Preservado

- Catálogo, contato, formulário, PWA, início no topo e Manifesto sticky sem alteração estrutural.

## [2.0.5] - 2026-11-07

### Adicionado

- Manifesto editorial em três capítulos (Curadoria, Acesso, Proximidade) com mídia sticky, crossfade de imagens e contador 01/03.
- Navegação por `IntersectionObserver`, sem listener de scroll e sem alterar a arquitetura da página.
- No mobile, mídia estática e capítulos empilhados; em `prefers-reduced-motion`, tudo estático.

### Alterado

- Controles flutuantes de música e concierge ficam ocultos durante os capítulos para não cobrir o texto.
- Versão dos assets para `?v=2.0.5` e `package.json` para `2.0.5`.

## [2.0.4] - 2026-11-07

### Removido

- Seção "A experiência Miplace" e o mockup de celular 3D, a pedido do usuário; o layout anterior entre Manifesto e Números foi restaurado.
- CSS, JavaScript, chaves de i18n e referências documentais do showcase removidos.

### Mantido

- Início da página sempre no topo.
- Revelações por máscara, stagger, contador e demais animações de seção.
- Música, contato individual das lojas, formulário e catálogo intactos.

### Notas

- O estudo de um novo scroll premium está em elaboração com Íris, Afrodite e Atena; a direção aprovada será aplicada em uma próxima versão.

## [2.0.3] - 2026-11-07

### Adicionado

- Seção "A experiência Miplace" com celular 3D controlado pelo scroll: três slides, troca de imagens, contador e barra de progresso.
- Revelações por máscara e stagger entre as seções; título da experiência em PT/EN/ES.
- Página sempre inicia no topo: `scrollRestoration` manual e reset instantâneo no carregamento/volta do histórico.

### Alterado

- Controles flutuantes de música e concierge ficam ocultos na experiência e no contato para não cobrir conteúdo.
- O snap global foi removido porque puxava a página para 124 px; a sensação de slides fica no showcase do celular e nas transições de seção.
- Versão dos assets elevada para `?v=2.0.3` e `package.json` para `2.0.3`.

### Acessibilidade

- `prefers-reduced-motion` mostra os três slides estáticos, sem rotação do celular.
- Contador, slides e imagens têm estados `aria-hidden` coerentes.

## [2.0.2] - 2026-11-07

### Alterado

- Contato: lista individual das 4 lojas com WhatsApp e telefone, além do formulário com destino padrão `contasgeraljack@gmail.com`.
- Formulário: fallback por e-mail (`mailto`) e WhatsApp quando a API não estiver configurada.
- Hero: vídeo 1080×1080 com poster 1080, painel 1:1 e enquadramento sem corte; master 720p original mantido como fallback.
- Manifesto: imagem trocada para `honor/magic8lite-3.webp` (Honor Magic 8 Lite).
- Versão dos assets para `?v=2.0.2` e `package.json` para `2.0.2`.

### Notas

- O vídeo foi upscalado de 720p para 1080p com Lanczos; 4K real exige o master original em resolução maior.
- O envio automático do formulário para o Gmail depende de `RESEND_API_KEY` e `CONTACT_FROM_EMAIL` verificados na Vercel; sem isso, a API responde 503 e o site oferece e-mail/WhatsApp.

## [2.0.1] - 2026-11-07

### Alterado

- Hero sem moldura: o vídeo passou a ocupar o painel cinematográfico inteiro, com revelação por máscara, zoom lento e palavras animadas.
- Faixa de marcas em movimento entre o hero e o manifesto; títulos com revelação por máscara e stagger nos números e cards.
- Música de fundo restaurada com controle flutuante, volume baixo, fade-in e início apenas após interação do usuário.
- Loja Kassouf removida do grupo: agora são 4 lojas, 3 em Piracicaba e 1 em Amparo. Contagens, JSON-LD, FAQ, páginas legais e docs atualizados.
- Versão dos assets elevada para `?v=2.0.1` e `package.json` para `2.0.1`.

### Corrigido

- Service worker: scripts em network-first, CSS e MP3 fora do cache do worker e precache versionado.
- Contagem de lojas no bloco de números corrigida para 4.
- Concierge oculto no hero para não cobrir CTAs; aparece após o primeiro scroll.

## [2.0.0] - 2026-11-07

### Adicionado

- Home corporativa da Miplace Group com as seções A Miplace, Negócios, Marcas, Presença, Compromissos, Carreiras, Imprensa, Coleção e Contato.
- Páginas legais publicáveis: `privacidade.html`, `termos.html` e `acessibilidade.html`, com data de atualização e canal de contato pelo formulário.
- Documentação de entrega: `README.md`, `docs/olimpo/DOCS.md` e ampliação de `docs/olimpo/PENDENCIAS.md`.
- Camada corporativa em português, inglês e espanhol no módulo `modules/i18n.js`, carregada pelo `index.html`.
- Formulário de contato com validação, consentimento, honeypot e fallback por WhatsApp, integrado à API `POST /api/contact`.
- Declaração de acessibilidade com meta WCAG 2.2 AA, medidas adotadas, limitações conhecidas e canal para reportar barreiras.

### Alterado

- Posicionamento da marca de "catálogo local" para grupo de tecnologia, preservando a assinatura editorial Miplace Magazine na coleção.
- Navegação corporativa com âncoras estáveis e links para as páginas legais no rodapé.
- Identidade visual editorial: papel quente, tinta, oxblood e champagne; seções escuras em verde profundo.
- Experiência do catálogo preservada: 27 produtos, 9 marcas, busca, filtros, modal, lightbox e favoritos.
- Conteúdo institucional passou a usar linguagem de compromisso para temas ainda sem indicadores auditados.

### Corrigido

- Música de fundo restaurada com controle explícito, volume baixo e início apenas após interação.
- Ajustes de hierarquia de headings, foco visível e respeito a `prefers-reduced-motion`.
- Atualização das referências de cache dos assets para a versão 2.0.0.
- JSON-LD estático de `Organization`, `WebSite` e das 4 lojas, sem horários não confirmados.
- Service worker: URLs versionadas no precache e CSS fora do cache do worker para evitar resposta opaca no CSSOM.
- Rodapé com folga para os botões fixos e contraste AA no texto legal.
- Opções "Privacidade" e "Acessibilidade" no formulário e rótulo traduzido no fallback de WhatsApp.
- Hero sem moldura, com vídeo em painel cinematográfico, zoom lento, revelação por máscara e palavras animadas.
- Faixa de marcas em movimento e stagger nas seções, números e cards de negócios.
- Loja Kassouf removida do grupo: agora são 4 lojas, 3 em Piracicaba e 1 em Amparo.

### Segurança

- Headers de segurança e CSP mantidos em `vercel.json`.
- Formulário sem exposição de segredos no cliente; chaves da API permanecem no servidor.
- Política de privacidade passa a explicar coleta, finalidades, bases legais, retenção e direitos do titular.

### Notas

- Não há registro retroativo confiável das versões anteriores neste arquivo; o histórico está no Git do repositório.
- A versão de `package.json` é `2.0.0`; os assets usam `?v=2.0.0` e o `sw.js` usa `BUILD_TIMESTAMP` próprio.
- Razão social, CNPJ, encarregado de dados e prazos de retenção dependem de validação jurídica e estão registrados em `docs/olimpo/PENDENCIAS.md`.
- Textos legais são minutas sujeitas a revisão jurídica antes da publicação definitiva.
