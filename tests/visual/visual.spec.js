// @ts-nocheck
'use strict';

const path = require('path');
const { test, expect } = require('@playwright/test');

const HIDE = path.join(__dirname, 'hide-floating.css');

const VIEWPORTS = { desktop: { width: 1280, height: 800 }, mobile: { width: 390, height: 844 } };

const SECTIONS = {
    header: '#navbar', hero: '#inicio', sobre: '#sobre', numeros: '#numeros', negocios: '#negocios',
    marcas: '#marcas', presenca: '#presenca', compromissos: '#compromissos', carreiras: '#carreiras',
    imprensa: '#imprensa', catalogo: '#catalogo', contato: '#contato', footer: 'footer.site-footer',
};

/** Carrega tudo o que é preguiçoso para a captura ser determinística. */
async function settle(page) {
    await page.locator('#products-grid > *').first().waitFor();
    await page.evaluate(async () => {
        document.querySelectorAll('img[loading="lazy"]').forEach(img => { img.loading = 'eager'; });
        await Promise.all([...document.images].map(img => img.decode().catch(() => {})));
        await document.fonts.ready;
        const video = document.querySelector('video');
        if (video) { video.pause(); video.removeAttribute('autoplay'); video.load(); }
    });
    await page.waitForTimeout(600);
}

for (const [device, viewport] of Object.entries(VIEWPORTS)) {
    test.describe(device, () => {
        test.use({ viewport });

        test('seções da home', async ({ page }) => {
            await page.goto('/');
            await settle(page);
            for (const [name, selector] of Object.entries(SECTIONS)) {
                // O próprio header precisa aparecer na captura dele.
                const options = name === 'header' ? {} : { stylePath: HIDE };
                await expect.soft(page.locator(selector)).toHaveScreenshot(`${device}-${name}.png`, options);
            }
        });

        test('modal de produto', async ({ page }) => {
            await page.goto('/#produto-moto-g47-5g');
            await settle(page);
            await expect(page.locator('#product-modal')).toBeVisible();
            await page.evaluate(() => document.activeElement?.blur());
            await expect.soft(page).toHaveScreenshot(`${device}-modal.png`);
        });

        test('favoritos', async ({ page }) => {
            await page.goto('/');
            await settle(page);
            await expect.soft(page).toHaveScreenshot(`${device}-topo.png`);
            await page.locator('#products-grid [data-wishlist-toggle]').first().click();
            await page.locator('#wishlist-fab').click();
            await page.waitForTimeout(600);
            await page.evaluate(() => document.activeElement?.blur());
            await expect.soft(page.locator('#wishlist-drawer')).toHaveScreenshot(`${device}-drawer.png`);
        });

        test('estado vazio e menus', async ({ page }) => {
            await page.goto('/?q=zzzz');
            await settle(page);
            await expect.soft(page.locator('#products-grid')).toHaveScreenshot(`${device}-vazio.png`, { stylePath: HIDE });
            await page.evaluate(() => window.scrollTo(0, 0));
            if (device === 'mobile') await page.locator('#hamburger-btn').click();
            else await page.locator('[data-toggle-contato]').click();
            await page.waitForTimeout(500);
            await expect.soft(page).toHaveScreenshot(`${device}-menu.png`);
        });

        test('lightbox', async ({ page }) => {
            await page.goto('/#produto-moto-g47-5g');
            await settle(page);
            await page.locator('.modal-thumb').first().click();
            await page.waitForTimeout(600);
            await page.evaluate(() => document.activeElement?.blur());
            await expect.soft(page).toHaveScreenshot(`${device}-lightbox.png`);
        });

        test('falha ao carregar o catálogo', async ({ page }) => {
            await page.route('**/produtos.json*', route => route.fulfill({ status: 500, body: '' }));
            await page.goto('/');
            const retry = page.locator('#produtos-retry-btn');
            await retry.waitFor({ timeout: 30000 });
            await page.evaluate(() => document.fonts.ready);
            await expect.soft(retry.locator('..')).toHaveScreenshot(`${device}-erro.png`, { stylePath: HIDE });
        });

        test('páginas legais', async ({ page }) => {
            for (const name of ['privacidade', 'termos', 'acessibilidade']) {
                await page.goto(`/${name}.html`);
                await page.evaluate(() => document.fonts.ready);
                await expect.soft(page).toHaveScreenshot(`${device}-${name}.png`, { fullPage: true });
            }
        });
    });
}
