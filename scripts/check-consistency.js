// ============================================================
// scripts/check-consistency.js
// Falha (exit 1) se houver drift entre as fontes que o release
// manual costuma dessincronizar:
//   - ?v= dos assets em todas as páginas HTML == versão do package.json
//   - ASSET_VERSION do sw.js == package.json
//   - content/company.json facts.products == total de produtos.json
//   - lista de marcas igual em catalog.js, validate-products.js e test-site.js
//   - nenhum style="" no HTML e nos templates JS (usar classes)
// Uso: node scripts/check-consistency.js
// ============================================================
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
let failures = 0;

function fail(message) {
    failures += 1;
    console.error(`✗ ${message}`);
}

function read(rel) {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

const pkg = JSON.parse(read('package.json'));
const version = pkg.version;
if (!/^\d+\.\d+\.\d+$/.test(version)) fail(`package.json com versão inválida: ${version}`);

// --- ?v= em todas as páginas HTML ---
const htmlFiles = ['index.html', 'privacidade.html', 'termos.html', 'acessibilidade.html', 'offline.html'];
for (const file of htmlFiles) {
    const html = read(file);
    const versions = [...html.matchAll(/\?v=([0-9]+\.[0-9]+\.[0-9]+)/g)].map((m) => m[1]);
    const stale = [...new Set(versions.filter((v) => v !== version))];
    if (stale.length > 0) {
        fail(`${file} referencia asset(s) com ?v=${stale.join(', ')} (package.json está em ${version})`);
    }
}

// --- ASSET_VERSION do service worker ---
const sw = read('sw.js');
const swMatch = sw.match(/const ASSET_VERSION = '([^']+)'/);
if (!swMatch) fail('sw.js sem ASSET_VERSION');
else if (swMatch[1] !== version) fail(`sw.js ASSET_VERSION=${swMatch[1]} difere de package.json (${version})`);

// --- Contagem de produtos em company.json ---
const products = JSON.parse(read('produtos.json'));
const company = JSON.parse(read('content/company.json'));
const companyCount = company && company.facts ? company.facts.products : null;
if (companyCount !== products.length) {
    fail(`content/company.json facts.products=${companyCount} difere de produtos.json (${products.length} produtos)`);
}

// --- Marcas sincronizadas entre as três listas ---
function quotedList(text, regex) {
    const match = text.match(regex);
    if (!match) return null;
    return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

const fromCatalog = quotedList(read('modules/catalog.js'), /const brands = \[([^\]]+)\]/);
const fromValidate = quotedList(read('scripts/validate-products.js'), /ALLOWED_BRANDS = new Set\(\[([^\]]+)\]\)/);
const fromTestSite = quotedList(read('scripts/test-site.js'), /ALLOWED_BRANDS = new Set\(\[([\s\S]*?)\]\)/);

const catalogBrands = fromCatalog
    ? fromCatalog.filter((b) => b !== 'Todos' && b !== 'Tablets').slice().sort()
    : null;
const validateBrands = fromValidate ? fromValidate.slice().sort() : null;
const testSiteBrands = fromTestSite ? fromTestSite.slice().sort() : null;

function sameList(a, b) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
}

// O catálogo pode exibir um subconjunto das marcas válidas (marca sem produto
// no momento não ganha botão de filtro vazio), mas nunca uma marca fora da allowlist.
if (!Array.isArray(catalogBrands) || !Array.isArray(validateBrands)
    || catalogBrands.some((brand) => !validateBrands.includes(brand))) {
    fail(`modules/catalog.js tem marca fora de scripts/validate-products.js: ${catalogBrands} vs ${validateBrands}`);
}
if (!sameList(validateBrands, testSiteBrands)) {
    fail(`marcas divergem entre validate-products.js e test-site.js: ${validateBrands} vs ${testSiteBrands}`);
}

// --- Sem style="" inline: estilo vive em classes (design/tokens.css + styles.css) ---
const templates = ['index.html', 'app.js', 'stores.js', 'modules/catalog.js', 'modules/modal.js', 'modules/wishlist.js'];
for (const file of templates) {
    const count = read(file).split(' style="').length - 1;
    if (count > 0) fail(`${file} tem ${count} atributo(s) style="" — use classes`);
}

if (failures > 0) {
    console.error(`\n✗ check-consistency: ${failures} problema(s) (versão ${version})`);
    process.exit(1);
}

console.log(`✓ consistência OK — versão ${version}, ${products.length} produtos, ${catalogBrands.length} marcas sincronizadas`);
