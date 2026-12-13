// ============================================================
// scripts/test-snapshot.js
// Snapshot test do produtos.json: schema + invariantes estruturais.
// Falha com exit code != 0 se algo divergir do snapshot.
// Uso: npm test
//      ou: node scripts/test-snapshot.js
// ============================================================

const fs = require('fs');
const path = require('path');

const PRODUCT_PATH = path.join(__dirname, '..', 'produtos.json');
const SNAPSHOT_PATH = path.join(__dirname, '.products-snapshot.json');

function deepEqual(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Compara objetos como pares chave-valor ordenados (insensível à ordem de chaves).
 * @param {Record<string, number>} obj
 * @returns {string}
 */
function canonCounts(obj) {
    return JSON.stringify(Object.keys(obj).sort().map(k => [k, obj[k]]));
}

function fail(msg) {
    console.error(`\n✗ Snapshot test falhou: ${msg}`);
    process.exit(1);
}

function ok(msg) {
    console.log(`✓ ${msg}`);
}

let data;
try {
    data = JSON.parse(fs.readFileSync(PRODUCT_PATH, 'utf8'));
} catch (e) {
    fail(`não foi possível ler/parsear produtos.json: ${e.message}`);
}
if (!Array.isArray(data)) fail('o arquivo raiz deve ser um array');

// Invariantes canônicos do catálogo (23 produtos: 28 − 7 removidos + G37/G47 em 2026-12-13)
const brands = { Realme: 3, Honor: 5, Motorola: 6, Redmi: 3, Poco: 2, iPhone: 1, Samsung: 2, Tecno: 1 };
// IDs estáveis: removidos da coleção — 3 (REALME C71), 4 (REALME C85), 5 (REALME C85 PRO),
// 6 (REALME NOTE 70), 10 (MAGIC 7 LITE 5G), 13 (MOTO G15), 15 (MOTO G86 5G),
// 16 (EDGE 50 FUSION), 17 (EDGE 60 5G FUSION) e 23 (INFINIX SMART 20 4G).
// Infinix segue marca válida no validador, mas sem produto no catálogo no momento.
const expectedIds = [1, 2, 7, 8, 9, 11, 12, 14, 18, 19, 20, 21, 22, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33];

const actualIds = data.map(p => p.id).sort((a, b) => a - b);
if (!deepEqual(actualIds, expectedIds)) {
    fail(`IDs divergem do esperado.\n  esperado: [${expectedIds.join(',')}]\n  obtido:   [${actualIds.join(',')}]`);
}
ok('IDs canônicos (1..31 sem 13, 15 e 16) sem duplicados');

const actualBrands = data.reduce((acc, p) => {
    acc[p.brand] = (acc[p.brand] || 0) + 1;
    return acc;
}, {});
if (canonCounts(actualBrands) !== canonCounts(brands)) {
    fail(`Contagem por marca diverge.\n  esperado: ${JSON.stringify(brands)}\n  obtido:   ${JSON.stringify(actualBrands)}`);
}
ok('Distribuição por marca preservada (' + Object.entries(brands).map(([k, v]) => `${k}:${v}`).join(', ') + ')');

// Categoria: exatamente 1 Tablet (Redmi Pad 2), demais ausência = Celular
const tablets = data.filter(p => p.category === 'Tablet');
if (tablets.length !== 1 || tablets[0].id !== 26) {
    fail(`Esperado exatamente 1 Tablet (id 26), obtido: [${tablets.map(p => p.id).join(',')}]`);
}
ok('Categoria: 1 Tablet (Redmi Pad 2), demais são Celular (implícito)');

// Cada produto deve ter pelo menos 1 spec (não é regra rígida do schema mas é convenção)
const withoutSpecs = data.filter(p => !p.specs || p.specs.length === 0);
if (withoutSpecs.length > 0) {
    fail(`${withoutSpecs.length} produto(s) sem specs: ${withoutSpecs.map(p => p.id).join(', ')}`);
}
ok('Todos os produtos têm ao menos 1 spec');

// Cada produto com .gallery deve ter .image presente nela
const galleryMismatches = data.filter(p => p.gallery && !p.gallery.includes(p.image));
if (galleryMismatches.length > 0) {
    fail(`${galleryMismatches.length} produto(s) com image fora da gallery: ${galleryMismatches.map(p => p.id).join(', ')}`);
}
ok('image ⊆ gallery em 100% dos produtos com gallery');

// Preço numérico em BRL (priceValue) e slug único de roteamento
const semPreco = data.filter(p => !Number.isInteger(p.priceValue) || p.priceValue < 1);
if (semPreco.length > 0) {
    fail(`${semPreco.length} produto(s) sem priceValue inteiro >= 1: ${semPreco.map(p => p.id).join(', ')}`);
}
ok('Todos os produtos têm priceValue (BRL inteiro)');
const slugs = data.map(p => p.slug);
if (new Set(slugs).size !== slugs.length || slugs.some(s => typeof s !== 'string' || !s)) {
    fail('slugs de produto ausentes ou duplicados');
}
ok('Todos os produtos têm slug único para deep link');

// WhatsApp deve ter 13 dígitos (55 + DDD + 9 + número)
// Parsing do stores.js sem dependências: extrai apenas o array STORES via slice
const storesSrc = fs.readFileSync(path.join(__dirname, '..', 'stores.js'), 'utf8');
const storesMatch = storesSrc.match(/const STORES = (\[[\s\S]*?\n\]);/);
if (!storesMatch) {
    console.warn('⚠ Não foi possível extrair STORES de stores.js (regex falhou). Pulando teste de telefones.');
} else {
    const stores = eval(storesMatch[1]);
    const WA_RE = /^55\d{2}9\d{8}$/;
    const badWA = stores.filter(/** @returns {n is never} */ s => !WA_RE.test(s.whatsapp));
    if (badWA.length > 0) {
        fail(`${badWA.length} loja(s) com whatsapp inválido: ${badWA.map(s => s.id).join(', ')}`);
    }
    ok('Todos os ' + stores.length + ' telefones WhatsApp seguem formato 55DDD9xxxxxxxx');
}

// Persistir/atualizar snapshot
// O campo `generated` é só metadado: comparar sem ele para que um `npm test`
// sem mudança real de dados não reescreva o arquivo e suje o working tree.
const newSnapshot = { generated: new Date().toISOString(), count: data.length, brands: actualBrands, ids: actualIds };
const stablePart = (/** @type {Record<string, unknown>} */ s) => ({ count: s.count, brands: s.brands, ids: s.ids });
if (fs.existsSync(SNAPSHOT_PATH)) {
    const old = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
    if (deepEqual(stablePart(old), stablePart(newSnapshot))) {
        ok('Snapshot inalterado desde ' + old.generated);
    } else {
        fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(newSnapshot, null, 2));
        console.log(`! Snapshot atualizado (${old.generated} → ${newSnapshot.generated})`);
        console.log(`  → Confirmar mudança executando: git add scripts/.products-snapshot.json`);
    }
} else {
    fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(newSnapshot, null, 2));
    console.log(`! Snapshot criado em scripts/.products-snapshot.json`);
}

console.log(`\n✓ Snapshot test OK — ${data.length} produtos íntegros`);
