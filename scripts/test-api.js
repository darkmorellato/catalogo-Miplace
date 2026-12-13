// ============================================================
// scripts/test-api.js
// Testes do handler POST /api/contact sem rede e sem Resend:
// método, content-type, validações, honeypot, payload grande,
// rate-limit e ausência de configuração de e-mail (503 esperado).
// Uso: npm run test:api
// ============================================================
'use strict';

const assert = require('node:assert/strict');
const handler = require('../api/contact');

const savedEnv = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    CONTACT_FROM_EMAIL: process.env.CONTACT_FROM_EMAIL,
    CONTACT_TO_EMAIL: process.env.CONTACT_TO_EMAIL,
};
delete process.env.RESEND_API_KEY;
delete process.env.CONTACT_FROM_EMAIL;
delete process.env.CONTACT_TO_EMAIL;

let ipCounter = 0;
function nextIp() {
    ipCounter += 1;
    return `198.51.100.${ipCounter}`;
}

/**
 * @param {unknown} body
 * @param {string} [ip]
 * @param {Record<string, string>} [headers]
 * @returns {Promise<{ status: number, body: any, headers: Record<string, string> }>}
 */
async function call(body, ip, headers = {}) {
    const req = {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body,
        socket: { remoteAddress: ip || nextIp() },
    };
    const resHeaders = {};
    let raw = '';
    const res = {
        statusCode: 0,
        setHeader(name, value) { resHeaders[name.toLowerCase()] = value; },
        end(chunk) { raw = String(chunk || ''); },
    };
    await handler(req, res);
    return { status: res.statusCode, body: raw ? JSON.parse(raw) : null, headers: resHeaders };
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

async function main() {
    await test('GET retorna 405', async () => {
        const req = { method: 'GET', headers: {}, socket: { remoteAddress: nextIp() } };
        const res = { statusCode: 0, setHeader() {}, end() {} };
        await handler(req, res);
        assert.equal(res.statusCode, 405);
    });

    await test('content-type não-JSON retorna 415', async () => {
        const result = await call(validPayload(), nextIp(), { 'content-type': 'text/plain' });
        assert.equal(result.status, 415);
    });

    await test('e-mail de exemplo é rejeitado (400 email)', async () => {
        const result = await call({ ...validPayload(), email: 'foo@example.com' });
        assert.equal(result.status, 400);
        assert.ok(result.body.errors.some((e) => e.field === 'email'));
    });

    await test('telefone fora do formato retorna 400 phone', async () => {
        const result = await call({ ...validPayload(), phone: '19989354849' });
        assert.equal(result.status, 400);
        assert.ok(result.body.errors.some((e) => e.field === 'phone'));
    });

    await test('mensagem curta retorna 400 message', async () => {
        const result = await call({ ...validPayload(), message: 'oi' });
        assert.equal(result.status, 400);
        assert.ok(result.body.errors.some((e) => e.field === 'message'));
    });

    await test('sem consentimento retorna 400 consent', async () => {
        const result = await call({ ...validPayload(), consent: false });
        assert.equal(result.status, 400);
        assert.ok(result.body.errors.some((e) => e.field === 'consent'));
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

    for (const [key, value] of Object.entries(savedEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }

    if (failures > 0) {
        console.error(`\n✗ test-api: ${failures} falha(s)`);
        process.exit(1);
    }
    console.log('\n✓ test-api OK — handler de contato íntegro');
}

main().catch((error) => {
    console.error(`✗ test-api: ${error.message}`);
    process.exit(1);
});
