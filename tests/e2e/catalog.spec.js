// @ts-nocheck
'use strict';

const fs = require('fs');
const { test, expect } = require('@playwright/test');

const products = JSON.parse(fs.readFileSync('produtos.json', 'utf8'));
const cards = page => page.locator('#products-grid [data-id]');

function normalize(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

function expectedSearchCount(term) {
    const tokens = normalize(term).split(' ').filter(Boolean);
    return products.filter(p => {
        const text = normalize([
            p.name, p.brand, p.category || 'Celular', p.description || '',
            ...(p.specs || []).map(s => s.value),
            typeof p.priceValue === 'number' ? String(p.priceValue) : '',
        ].join(' '));
        return tokens.every(token => text.includes(token));
    }).length;
}

test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(cards(page)).toHaveCount(products.length);
});

test('filtro de marca reduz a grade', async ({ page }) => {
    await page.locator('[data-brand="Honor"]').click();
    await expect(cards(page)).toHaveCount(products.filter(p => p.brand === 'Honor').length);
    await expect(page.locator('#products-grid [data-id]').first()).toContainText('HONOR');
    await page.locator('[data-brand="Todos"]').click();
    await expect(cards(page)).toHaveCount(products.length);
});

test('filtro de preço: sob consulta e até R$ 1.599', async ({ page }) => {
    await page.selectOption('#price-filter', 'on-request');
    const onRequest = products.filter(p => p.availability === 'on-request');
    await expect(cards(page)).toHaveCount(onRequest.length);
    await expect(page.locator('#products-grid')).toContainText('Sob Consulta');
    for (const p of onRequest) {
        await expect(page.locator('#products-grid')).toContainText(p.name);
    }

    await page.selectOption('#price-filter', 'up-to-1599');
    const expected = products.filter(p => p.availability !== 'on-request' && p.priceValue <= 1599).length;
    await expect(cards(page)).toHaveCount(expected);

    await page.selectOption('#price-filter', 'all');
    await expect(cards(page)).toHaveCount(products.length);
});

test('filtros vêm da URL e limpar remove os parâmetros', async ({ page }) => {
    await page.goto('/?marca=Honor&preco=up-to-1599');
    const expected = products.filter(p => p.brand === 'Honor' && p.availability !== 'on-request' && p.priceValue <= 1599).length;
    await expect(cards(page)).toHaveCount(expected);
    await expect(page.locator('#search-count')).toContainText(`${expected} resultados encontrados`);
    await page.locator('[data-brand="Todos"]').click();
    await expect(cards(page)).toHaveCount(products.filter(p => p.availability !== 'on-request' && p.priceValue <= 1599).length);
    expect(page.url()).not.toContain('marca=');
    expect(page.url()).toContain('preco=up-to-1599');
});

test('busca é insensível a acentos e por tokens', async ({ page }) => {
    await page.locator('#search-input').fill('camera');
    await expect(cards(page)).toHaveCount(expectedSearchCount('camera'));
    await page.locator('#search-input').fill('honor play');
    await expect(cards(page)).toHaveCount(1);
    await expect(page.locator('#products-grid')).toContainText('HONOR PLAY 20A');
});

test('abrir pelo teclado grava o hash e Esc fecha limpando a URL', async ({ page }) => {
    await page.locator('#products-grid .card-open-btn').first().focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#product-modal')).toBeVisible();
    await expect(page.locator('#modal-content h2').first()).toContainText('HONOR PLAY 20A');
    await expect(page).toHaveURL(/#produto-honor-play-20a$/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#product-modal')).toBeHidden();
    await expect(page).not.toHaveURL(/#produto-/);
});

test('deep link abre o produto direto e compartilhar copia o link', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-write', 'clipboard-read']);
    page.on('dialog', dialog => dialog.dismiss());
    await page.goto('/#produto-moto-g47-5g');
    await expect(page.locator('#product-modal')).toBeVisible();
    await expect(page.locator('#modal-content h2').first()).toContainText('MOTO G47');
    await page.locator('#modal-share-btn').click();
    await expect(page.locator('#modal-share-btn')).toHaveAttribute('title', 'Link copiado!');
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain('#produto-moto-g47-5g');
});

test('modal: alterna e fecha os contatos das lojas por cidade', async ({ page }) => {
    await page.goto('/#produto-moto-g47-5g');
    const panels = page.locator('#product-modal [data-contacts-panel]');
    const toggles = page.locator('#product-modal [data-contacts-toggle]');

    // Começa tudo fechado: o painel abre para cima e só cabe depois do clique.
    await expect(panels.nth(0)).toBeHidden();
    await expect(panels.nth(1)).toBeHidden();

    await toggles.nth(0).click();
    await expect(panels.nth(0)).toBeVisible();

    await toggles.nth(1).click();
    await expect(panels.nth(1)).toBeVisible();
    await expect(panels.nth(0)).toBeHidden();

    await panels.nth(1).locator('[data-contacts-close]').click();
    await expect(panels.nth(1)).toBeHidden();
});
