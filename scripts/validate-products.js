// ============================================================
// scripts/validate-products.js
// Valida o schema de produtos.json e regras cruzadas.
// Falha com exit code != 0 se algo estiver errado.
// Uso:   node scripts/validate-products.js
// ============================================================

const fs = require('fs');
const path = require('path');

const PRODUCT_PATH = path.join(__dirname, '..', 'produtos.json');
const ROOT = path.join(__dirname, '..');
const ALLOWED_BRANDS = new Set(['Realme', 'Honor', 'Motorola', 'Redmi', 'Poco', 'iPhone', 'Samsung', 'Infinix', 'Tecno']);
const ALLOWED_CATEGORIES = new Set(['Celular', 'Tablet']);
const REQUIRED_FIELDS = ['id', 'brand', 'name', 'slug', 'image'];
const ALLOWED_AVAILABILITY = new Set(['available', 'on-request']);
const MAX_IMAGE_BYTES = 350 * 1024;

function fail(msg) {
    console.error(`\n✗ produtos.json inválido: ${msg}`);
    process.exit(1);
}

function ok(msg) {
    console.log(`✓ ${msg}`);
}

let data;
try {
    const raw = fs.readFileSync(PRODUCT_PATH, 'utf8');
    data = JSON.parse(raw);
} catch (e) {
    fail(`não foi possível ler/parsear: ${e.message}`);
}

if (!Array.isArray(data)) fail('o arquivo raiz deve ser um array');
if (data.length === 0) fail('o array está vazio');

const seenIds = new Set();
const seenSlugs = new Set();
const seenRefs = new Set();

data.forEach((p, i) => {
    const ctx = `produto[${i}]`;

    if (typeof p !== 'object' || p === null) fail(`${ctx} não é um objeto`);

    for (const f of REQUIRED_FIELDS) {
        if (!(f in p)) fail(`${ctx} (id=${p.id ?? '?'}) sem campo obrigatório "${f}"`);
    }

    if (typeof p.id !== 'number' || !Number.isInteger(p.id) || p.id < 1) {
        fail(`${ctx} .id deve ser inteiro >= 1 (recebido: ${p.id})`);
    }
    if (seenIds.has(p.id)) fail(`id duplicado: ${p.id}`);
    seenIds.add(p.id);

    if (!ALLOWED_BRANDS.has(p.brand)) {
        fail(`${ctx} .brand "${p.brand}" não está em [${[...ALLOWED_BRANDS].join(', ')}]`);
    }

    if ('category' in p && p.category !== undefined && !ALLOWED_CATEGORIES.has(p.category)) {
        fail(`${ctx} .category "${p.category}" não está em [${[...ALLOWED_CATEGORIES].join(', ')}]`);
    }

    if (!fs.existsSync(path.join(ROOT, p.image))) {
        fail(`${ctx} .image "${p.image}" não existe no disco`);
    }
    if (fs.statSync(path.join(ROOT, p.image)).size > MAX_IMAGE_BYTES) {
        fail(`${ctx} .image "${p.image}" excede ${MAX_IMAGE_BYTES / 1024} KB — rode npm run optimize:images`);
    }

    if (typeof p.name !== 'string' || p.name.trim() === '') {
        fail(`${ctx} .name vazio ou não-string`);
    }

    if (typeof p.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)) {
        fail(`${ctx} .slug inválido (use minúsculas, números e hífens): ${p.slug}`);
    }
    if (seenSlugs.has(p.slug)) fail(`slug duplicado: ${p.slug}`);
    seenSlugs.add(p.slug);

    if (typeof p.image !== 'string' || !/\.(webp|png|jpg|jpeg)$/i.test(p.image)) {
        fail(`${ctx} .image deve terminar em .webp|.png|.jpg|.jpeg (recebido: ${p.image})`);
    }

    if ('price' in p || 'specialPrice' in p) {
        fail(`${ctx} campos legados price/specialPrice não são mais aceitos — use priceValue (number) e availability`);
    }
    if ('priceValue' in p && p.priceValue !== undefined
        && (typeof p.priceValue !== 'number' || !Number.isInteger(p.priceValue) || p.priceValue < 1)) {
        fail(`${ctx} .priceValue deve ser inteiro >= 1 em BRL (recebido: ${p.priceValue})`);
    }
    if ('availability' in p && p.availability !== undefined && !ALLOWED_AVAILABILITY.has(p.availability)) {
        fail(`${ctx} .availability "${p.availability}" não está em [${[...ALLOWED_AVAILABILITY].join(', ')}]`);
    }
    if ('description' in p && typeof p.description !== 'string') {
        fail(`${ctx} .description deve ser string quando presente`);
    }

    if ('specs' in p) {
        if (!Array.isArray(p.specs)) fail(`${ctx} .specs deve ser array`);
        p.specs.forEach((s, si) => {
            if (!s || typeof s !== 'object') fail(`${ctx} .specs[${si}] não é objeto`);
            if (typeof s.label !== 'string' || !s.label.trim()) fail(`${ctx} .specs[${si}].label inválido`);
            if (typeof s.value !== 'string' || !s.value.trim()) fail(`${ctx} .specs[${si}].value inválido`);
        });
    }

    if ('highlights' in p) {
        if (!Array.isArray(p.highlights)) fail(`${ctx} .highlights deve ser array`);
        p.highlights.forEach((h, hi) => {
            if (!h || typeof h !== 'object') fail(`${ctx} .highlights[${hi}] não é objeto`);
            if (typeof h.title !== 'string') fail(`${ctx} .highlights[${hi}].title inválido`);
            if (typeof h.text !== 'string') fail(`${ctx} .highlights[${hi}].text inválido`);
        });
    }

    if ('gallery' in p) {
        if (!Array.isArray(p.gallery) || p.gallery.length === 0) {
            fail(`${ctx} .gallery deve ser array não-vazio quando presente`);
        }
        p.gallery.forEach((g, gi) => {
            if (typeof g !== 'string' || !/\.(webp|png|jpg|jpeg)$/i.test(g)) {
                fail(`${ctx} .gallery[${gi}] deve ser string terminando em extensão de imagem`);
            }
            if (seenRefs.has(g)) {
                console.warn(`! ${ctx} .gallery[${gi}] duplica referência "${g}" (não fatal)`);
            }
            seenRefs.add(g);
            if (!fs.existsSync(path.join(ROOT, g))) {
                fail(`${ctx} .gallery[${gi}] "${g}" não existe no disco`);
            }
            if (fs.statSync(path.join(ROOT, g)).size > MAX_IMAGE_BYTES) {
                fail(`${ctx} .gallery[${gi}] "${g}" excede ${MAX_IMAGE_BYTES / 1024} KB — rode npm run optimize:images`);
            }
        });
        if (p.gallery && !p.gallery.includes(p.image)) {
            fail(`${ctx} .image ("${p.image}") não está presente em .gallery — adicione para o carrossel funcionar`);
        }
    }
});

ok(`${data.length} produtos validados (ids: ${[...seenIds].sort((a, b) => a - b).join(', ')})`);
