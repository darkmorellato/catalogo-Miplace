// ============================================================
// scripts/build-dist.js
// Monta dist/ (allowlist do site) para o Cloudflare Workers:
// só entra o que o site serve — nada de docs/scripts/testes.
// A API fica em functions/api/contact.js, chamada por worker.js.
// Uso: npm run build:pages
// ============================================================
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

const files = [
    'index.html',
    'privacidade.html',
    'termos.html',
    'acessibilidade.html',
    'offline.html',
    'styles.css',
    'tailwind.css',
    'produtos.json',
    'sw.js',
    'robots.txt',
    'sitemap.xml',
    'app.js',
    'stores.js',
    '_headers',
    'content/concierge-faq.json',
];

const products = JSON.parse(fs.readFileSync(path.join(ROOT, 'produtos.json'), 'utf8'));
const imageDirs = new Set(['logo']);
for (const p of products) {
    for (const ref of [p.image, ...(p.gallery || [])]) {
        if (ref) imageDirs.add(ref.split('/')[0]);
    }
}

const dirs = ['modules', 'fonts', 'favicon_io', 'audio', 'videos', ...imageDirs];

let copied = 0;
function copy(rel) {
    const src = path.join(ROOT, rel);
    if (!fs.existsSync(src)) {
        console.warn(`! ignorado (não existe): ${rel}`);
        return;
    }
    fs.cpSync(src, path.join(DIST, rel), { recursive: true });
    copied += 1;
}

files.forEach(copy);
dirs.forEach(copy);

// Tudo o que o service worker pré-cacheia precisa ter sido publicado.
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const precache = sw.slice(sw.indexOf('PRECACHE_URLS = ['), sw.indexOf('];', sw.indexOf('PRECACHE_URLS = [')));
const missing = [...precache.matchAll(/['`]\/([^'`$]+)/g)]
    .map((m) => m[1])
    .filter((rel) => !fs.existsSync(path.join(DIST, rel)));
if (missing.length > 0) {
    console.error(`✗ pré-cache do sw.js fora de dist/: ${missing.join(', ')}`);
    process.exit(1);
}

function dirSize(dir) {
    let total = 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        total += entry.isDirectory() ? dirSize(full) : fs.statSync(full).size;
    }
    return total;
}

console.log(`✓ dist/ montado: ${copied} entradas, ${Math.round(dirSize(DIST) / 1024 / 1024 * 10) / 10} MB`);
