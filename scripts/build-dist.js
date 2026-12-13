// ============================================================
// scripts/build-dist.js
// Monta dist/ (allowlist do site) para o Cloudflare Pages:
// só entra o que o site serve — nada de docs/scripts/testes.
// As Functions ficam em functions/ na raiz (o Pages lê de lá).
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
];

const products = JSON.parse(fs.readFileSync(path.join(ROOT, 'produtos.json'), 'utf8'));
const imageDirs = new Set(['logo']);
for (const p of products) {
    for (const ref of [p.image, ...(p.gallery || [])]) {
        if (ref) imageDirs.add(ref.split('/')[0]);
    }
}

const dirs = ['modules', 'fonts', 'favicon_io', 'audio', 'videos', 'lojas', ...imageDirs];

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

function dirSize(dir) {
    let total = 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        total += entry.isDirectory() ? dirSize(full) : fs.statSync(full).size;
    }
    return total;
}

console.log(`✓ dist/ montado: ${copied} entradas, ${Math.round(dirSize(DIST) / 1024 / 1024 * 10) / 10} MB`);
