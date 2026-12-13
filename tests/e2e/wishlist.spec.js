// @ts-nocheck
'use strict';

const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#products-grid [data-id]')).toHaveCount(23);
});

test('favoritar pelo card, abrir o drawer e remover o item', async ({ page }) => {
    const firstName = await page.locator('#products-grid [data-id]').first().locator('h3').innerText();
    await page.locator('#products-grid [data-wishlist-toggle]').first().click();
    await expect(page.locator('#wishlist-fab-count')).toHaveText('1');

    await page.locator('#wishlist-fab').click();
    await expect(page.locator('#wishlist-drawer')).toHaveClass(/open/);
    await expect(page.locator('#wishlist-drawer-content')).toContainText(firstName);
    await expect(page.locator('#wishlist-send')).toBeVisible();

    await page.locator('[data-wishlist-remove]').first().click();
    await expect(page.locator('#wishlist-fab-count')).toHaveText('0');
    await expect(page.locator('#wishlist-drawer-content')).toContainText('Sua lista está vazia');
});

test('importa lista compartilhada via ?wishlist=', async ({ page }) => {
    page.on('dialog', dialog => dialog.accept());
    await page.goto('/?wishlist=31,32');
    await expect(page.locator('#wishlist-fab-count')).toHaveText('2');
    await page.locator('#wishlist-fab').click();
    await expect(page.locator('#wishlist-drawer-content')).toContainText('HONOR PLAY 20A');
    await expect(page.locator('#wishlist-drawer-content')).toContainText('MOTO G37');
});
