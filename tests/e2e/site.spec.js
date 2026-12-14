// @ts-nocheck
'use strict';

const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

test('troca de idioma EN atualiza lang e navegação', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-lang="en"]').first().click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.desktop-nav a[href="#sobre"]')).toHaveText('About Miplace');
});

test('formulário: máscara de telefone e rejeição de e-mail de exemplo', async ({ page }) => {
    await page.goto('/#contato');
    await page.locator('#contact-name').fill('Maria Teste');
    await page.locator('#contact-email').fill('foo@example.com');
    await page.locator('#contact-phone').fill('19989354849');
    await expect(page.locator('#contact-phone')).toHaveValue('(19) 98935-4849');
    await page.locator('#contact-message').fill('Gostaria de mais informações sobre um produto do catálogo.');
    await page.locator('#contact-consent').check();
    await page.locator('#contact-form button[type="submit"]').click();
    await expect(page.locator('#contact-status')).toContainText('e-mail válido');
});

test('analytics remove PII e mantém campos seguros', async ({ page }) => {
    await page.goto('/');
    const payload = await page.evaluate(() => {
        const events = [];
        window.addEventListener('miplace:analytics', event => events.push(event.detail));
        window.MiplaceAnalytics.track('test_event', {
            email: 'maria@gmail.com',
            phone: '(19) 98935-4849',
            message: 'texto livre com segredo',
            item_name: 'Moto G37',
            safe: 'ok',
        });
        return events[events.length - 1];
    });
    expect(payload.event).toBe('test_event');
    expect(payload.email).toBeUndefined();
    expect(payload.phone).toBeUndefined();
    expect(payload.message).toBeUndefined();
    expect(payload.item_name).toBe('Moto G37');
    expect(payload.safe).toBe('ok');
});

test('concierge casa a intenção de parcelamento', async ({ page }) => {
    await page.goto('/');
    const result = await page.evaluate(() => {
        const match = window.MiplaceConcierge.match('como funciona o parcelamento no boleto?');
        return { score: match.score, id: match.intent ? match.intent.id : null };
    });
    expect(result.id).toBe('parcelamento');
    expect(result.score).toBeGreaterThanOrEqual(4);
});

test('a11y: home sem violações críticas ou sérias (axe)', async ({ page }) => {
    await page.goto('/');
    await page.locator('#products-grid .card-open-btn').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1500);
    const results = await new AxeBuilder({ page }).analyze();
    const blocking = results.violations.filter(v => ['critical', 'serious'].includes(v.impact));
    expect(blocking.map(v => `${v.id} (${v.impact}): ${v.nodes.length} nó(s)`)).toEqual([]);
});

test('a11y: modal e drawer abertos sem violações críticas ou sérias (axe)', async ({ page }) => {
    await page.goto('/');
    await page.locator('#products-grid .card-open-btn').first().click();
    await expect(page.locator('#product-modal')).toBeVisible();
    await page.waitForTimeout(700);
    const modalResults = await new AxeBuilder({ page }).include('#product-modal').analyze();
    const modalBlocking = modalResults.violations.filter(v => ['critical', 'serious'].includes(v.impact));
    expect(modalBlocking.map(v => `${v.id} (${v.impact}): ${v.nodes.length} nó(s)`)).toEqual([]);

    await page.keyboard.press('Escape');
    await page.locator('#products-grid [data-wishlist-toggle]').first().click();
    await page.locator('#wishlist-fab').click();
    await expect(page.locator('#wishlist-drawer')).toHaveClass(/open/);
    const drawerResults = await new AxeBuilder({ page }).include('#wishlist-drawer').analyze();
    const drawerBlocking = drawerResults.violations.filter(v => ['critical', 'serious'].includes(v.impact));
    expect(drawerBlocking.map(v => `${v.id} (${v.impact}): ${v.nodes.length} nó(s)`)).toEqual([]);
});

test('música: o primeiro clique liga, só o botão pausa', async ({ page }) => {
    await page.goto('/');
    const button = page.locator('#audio-control');
    const paused = () => page.locator('#bg-music').evaluate(audio => /** @type {HTMLAudioElement} */ (audio).paused);

    expect(await paused()).toBe(true);
    await page.locator('#inicio h1').click();
    await expect.poll(paused).toBe(false);
    await expect(button).toHaveAttribute('aria-pressed', 'true');

    await page.locator('#inicio h1').click();
    expect(await paused()).toBe(false);

    await button.click();
    await expect.poll(paused).toBe(true);
    await expect(button).toHaveAttribute('aria-pressed', 'false');

    await button.click();
    await expect.poll(paused).toBe(false);
});
