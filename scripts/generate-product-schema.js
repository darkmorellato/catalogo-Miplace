// ============================================================
// scripts/generate-product-schema.js
// Gera o JSON-LD ItemList/Product a partir de produtos.json e
// injeta no bloco <script id="product-schema"> do index.html.
// Roda no `npm run build` (generate:schema). Idempotente.
// ============================================================
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BASE_URL = 'https://miplacemagazine.com.br';
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

const products = JSON.parse(fs.readFileSync(path.join(ROOT, 'produtos.json'), 'utf8'));
const ordered = products.slice().sort((a, b) => {
    const byBrand = collator.compare(a.brand, b.brand);
    return byBrand !== 0 ? byBrand : collator.compare(a.name, b.name);
});

const itemListElement = ordered.map((product, index) => {
    const url = `${BASE_URL}/#produto-${product.slug}`;
    const item = {
        '@type': 'Product',
        name: product.name,
        image: `${BASE_URL}/${product.image}`,
        description: product.description || `${product.brand} ${product.name} na Miplace`,
        brand: { '@type': 'Brand', name: product.brand },
        url,
    };
    if (typeof product.priceValue === 'number' && product.availability !== 'on-request') {
        item.offers = {
            '@type': 'Offer',
            url,
            priceCurrency: 'BRL',
            price: String(product.priceValue),
            availability: 'https://schema.org/InStock',
            itemCondition: 'https://schema.org/NewCondition',
        };
    } else {
        item.offers = {
            '@type': 'Offer',
            url,
            availability: 'https://schema.org/PreOrder',
            itemCondition: 'https://schema.org/NewCondition',
        };
    }
    return {
        '@type': 'ListItem',
        position: index + 1,
        url,
        item,
    };
});

const schema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Miplace — A Coleção',
    numberOfItems: ordered.length,
    itemListElement,
};

const json = JSON.stringify(schema, null, 2).replace(/<\//g, '<\\/');

const indexPath = path.join(ROOT, 'index.html');
const html = fs.readFileSync(indexPath, 'utf8');
const pattern = /(<script id="product-schema"[^>]*>)[\s\S]*?(<\/script>)/;
if (!pattern.test(html)) {
    console.error('✗ generate-product-schema: bloco <script id="product-schema"> não encontrado no index.html');
    process.exit(1);
}
const updated = html.replace(pattern, `$1\n${json}\n$2`);
fs.writeFileSync(indexPath, updated);
console.log(`✓ product-schema gerado: ItemList com ${ordered.length} produto(s) injetado no index.html`);
