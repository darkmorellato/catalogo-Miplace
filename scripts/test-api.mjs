// ============================================================
// scripts/test-api.mjs
// Testes da Pages Function POST /api/contact sem rede e sem Resend:
// método, content-type, validações, honeypot, payload grande,
// rate-limit e ausência de configuração de e-mail (503 esperado).
// Uso: npm run test:api
// ============================================================

import assert from 'node:assert/strict';
import { onRequest, onRequestPost } from '../functions/api/contact.js';
import worker from '../worker.js';

let ipCounter = 0;
function nextIp() {
    ipCounter += 1;
    return `198.51.100.${ipCounter}`;
}

async function call(body, ip, headers = {}) {
    const request = new Request('http://localhost/api/contact', {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            'cf-connecting-ip': ip || nextIp(),
            ...headers,
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const response = await onRequestPost({ request, env: {} });
    const text = await response.text();
    return {
        status: response.status,
        body: text ? JSON.parse(text) : null,
        headers: Object.fromEntries(response.headers.entries()),
    };
}

function validPayload() {
    return {
        name: 'Maria Teste',
        email: 'maria.teste@gmail.com',
        phone: '(19) 98935-4849',
        subject: 'Vendas',
        message: 'Gostaria de mais informações sobre um produto do catálogo.',
        consent: true,
        website: '',
    };
}

let failures = 0;
async function test(name, fn) {
    try {
        await fn();
        console.log(`✓ ${name}`);
    } catch (error) {
        failures += 1;
        console.error(`✗ ${name}: ${error.message}`);
    }
}

await test('GET retorna 405', async () => {
    const request = new Request('http://localhost/api/contact');
    const response = await onRequest({ request, env: {} });
    assert.equal(response.status, 405);
});

await test('content-type não-JSON retorna 415', async () => {
    const result = await call(validPayload(), nextIp(), { 'content-type': 'text/plain' });
    assert.equal(result.status, 415);
});

await test('e-mail de exemplo é rejeitado (400 email)', async () => {
    const result = await call({ ...validPayload(), email: 'foo@example.com' });
    assert.equal(result.status, 400);
    assert.ok(result.body.errors.some(e => e.field === 'email'));
});

await test('telefone fora do formato retorna 400 phone', async () => {
    const result = await call({ ...validPayload(), phone: '19989354849' });
    assert.equal(result.status, 400);
    assert.ok(result.body.errors.some(e => e.field === 'phone'));
});

await test('telefone fixo formatado é aceito (chega ao 503 sem Resend)', async () => {
    const result = await call({ ...validPayload(), phone: '(19) 3333-4444' });
    assert.equal(result.status, 503);
});

await test('mensagem curta retorna 400 message', async () => {
    const result = await call({ ...validPayload(), message: 'oi' });
    assert.equal(result.status, 400);
    assert.ok(result.body.errors.some(e => e.field === 'message'));
});

await test('sem consentimento retorna 400 consent', async () => {
    const result = await call({ ...validPayload(), consent: false });
    assert.equal(result.status, 400);
    assert.ok(result.body.errors.some(e => e.field === 'consent'));
});

await test('honeypot preenchido retorna 200 silencioso', async () => {
    const result = await call({ ...validPayload(), website: 'http://spam.example' });
    assert.equal(result.status, 200);
    assert.equal(result.body.ok, true);
});

await test('payload válido sem Resend configurado retorna 503', async () => {
    const result = await call(validPayload());
    assert.equal(result.status, 503);
    assert.equal(result.body.code, 'EMAIL_NOT_CONFIGURED');
});

await test('corpo > 20 KB retorna 413', async () => {
    const result = await call({ ...validPayload(), message: 'x'.repeat(21000) });
    assert.equal(result.status, 413);
});

await test('rate-limit: 21ª requisição do mesmo IP retorna 429', async () => {
    const ip = nextIp();
    let last = null;
    for (let i = 0; i < 21; i += 1) {
        last = await call({}, ip);
    }
    assert.equal(last.status, 429);
    assert.equal(last.body.code, 'RATE_LIMITED');
    assert.ok(Number(last.headers['retry-after']) >= 1);
});

await test('e-mail enviado traz assunto em português, data de Brasília e reply-to', async () => {
    const realFetch = globalThis.fetch;
    let sent = null;
    globalThis.fetch = async (_url, init) => {
        sent = JSON.parse(init.body);
        return new Response('{}', { status: 200 });
    };
    try {
        const request = new Request('http://localhost/api/contact', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'cf-connecting-ip': nextIp() },
            body: JSON.stringify({ ...validPayload(), subject: 'sales' }),
        });
        const response = await onRequestPost({
            request,
            env: {
                RESEND_API_KEY: 'chave-de-teste',
                CONTACT_TO_EMAIL: 'miplace@miplace.ind.br',
                CONTACT_FROM_EMAIL: 'Miplace Group <miplace@miplace.ind.br>',
            },
        });
        assert.equal(response.status, 200);
        assert.equal(sent.subject, '[Site Miplace] Vendas');
        assert.equal(sent.reply_to, 'maria.teste@gmail.com');
        assert.match(sent.text, /Assunto: Vendas/);
        assert.match(sent.text, /Recebido em: \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2} \(horário de Brasília\)/);
    } finally {
        globalThis.fetch = realFetch;
    }
});

await test('worker: mídia responde 206 ao Range, 416 fora do arquivo e 200 sem Range', async () => {
    const env = { ASSETS: { fetch: async () => new Response('0123456789', { headers: { 'content-type': 'audio/mpeg' } }) } };
    const get = (range) => worker.fetch(new Request('https://miplace.ind.br/audio/a.mp3', range ? { headers: { range } } : {}), env);

    for (const [range, body, contentRange] of [
        ['bytes=0-1', '01', 'bytes 0-1/10'],
        ['bytes=7-', '789', 'bytes 7-9/10'],
        ['bytes=-3', '789', 'bytes 7-9/10'],
        ['bytes=5-99', '56789', 'bytes 5-9/10'],
    ]) {
        const response = await get(range);
        assert.equal(response.status, 206, range);
        assert.equal(await response.text(), body, range);
        assert.equal(response.headers.get('content-range'), contentRange, range);
        assert.equal(response.headers.get('content-type'), 'audio/mpeg');
    }
    assert.equal((await get('bytes=10-')).status, 416);
    assert.equal((await get()).status, 200);
});

if (failures > 0) {
    console.error(`\n✗ test-api: ${failures} falha(s)`);
    process.exit(1);
}
console.log('\n✓ test-api OK — handler de contato íntegro');
