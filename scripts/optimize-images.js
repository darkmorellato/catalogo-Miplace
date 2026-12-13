// ============================================================
// scripts/optimize-images.js
// Reduz as imagens referenciadas por produtos.json:
//   - largura máxima MAX_WIDTH (vitrine/modal não precisam mais que isso)
//   - re-encoda em WebP q80 quando o arquivo passa do orçamento
// Idempotente: rodar de novo não altera arquivos já otimizados.
// Uso: npm run optimize:images
// ============================================================
'use strict';

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const MAX_WIDTH = 1600;
const MAX_BYTES = 350 * 1024;

async function main() {
    const products = JSON.parse(fs.readFileSync(path.join(ROOT, 'produtos.json'), 'utf8'));
    const refs = new Set();
    for (const p of products) {
        if (p.image) refs.add(p.image);
        for (const g of p.gallery || []) refs.add(g);
    }

    let changed = 0;
    let savedBytes = 0;
    for (const rel of refs) {
        const file = path.join(ROOT, rel);
        if (!fs.existsSync(file)) continue;
        const before = fs.statSync(file).size;
        const meta = await sharp(file).metadata();
        const needsResize = (meta.width || 0) > MAX_WIDTH;
        const needsReencode = before > MAX_BYTES;
        if (!needsResize && !needsReencode) continue;

        const tmp = `${file}.tmp.webp`;
        let pipeline = sharp(file);
        if (needsResize) pipeline = pipeline.resize({ width: MAX_WIDTH, withoutEnlargement: true });
        pipeline = pipeline.webp({ quality: 80 });
        await pipeline.toFile(tmp);

        const after = fs.statSync(tmp).size;
        if (after < before) {
            fs.renameSync(tmp, file);
            changed += 1;
            savedBytes += before - after;
            console.log(`✓ ${rel}: ${Math.round(before / 1024)} KB → ${Math.round(after / 1024)} KB (largura ${meta.width})`);
        } else {
            fs.unlinkSync(tmp);
            console.log(`– ${rel}: já está no menor tamanho (${Math.round(before / 1024)} KB)`);
        }
    }

    console.log(`\n✓ optimize-images: ${changed} arquivo(s) otimizados, ${Math.round(savedBytes / 1024)} KB economizados`);
}

main().catch((error) => {
    console.error(`✗ optimize-images: ${error.message}`);
    process.exit(1);
});
