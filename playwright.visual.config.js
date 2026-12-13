// @ts-nocheck
'use strict';

// Regressão visual local (antes/depois de mexer em CSS). Fica fora do CI:
// a renderização de fontes muda entre máquinas, então as imagens de
// referência são geradas e comparadas no mesmo computador.
//   npm run test:visual -- --update-snapshots   (antes da mudança)
//   npm run test:visual                         (depois)
const { defineConfig } = require('@playwright/test');
const base = require('./playwright.config.js');

module.exports = defineConfig({
    ...base,
    testDir: './tests/visual',
    timeout: 120000,
    snapshotPathTemplate: '{testDir}/__snapshots__/{arg}{ext}',
    expect: { timeout: 15000, toHaveScreenshot: { maxDiffPixels: 0, threshold: 0, animations: 'disabled', caret: 'hide' } },
    use: { ...base.use, contextOptions: { reducedMotion: 'reduce' } },
});
