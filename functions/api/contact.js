// ============================================================
// POST /api/contact — Cloudflare Pages Function
// Formulário de contato do site Miplace (miplace.ind.br).
//
// Variáveis/segredos (Workers & Pages > Settings > Environment variables):
// - RESEND_API_KEY   (secret)
// - CONTACT_FROM_EMAIL (ex.: Miplace Group <miplace@miplace.ind.br>)
// - CONTACT_TO_EMAIL   (destino; ver wrangler.toml)
// ============================================================

const MAX_BODY_BYTES = 20 * 1024;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_MAX_KEYS = 10000;
const EMAIL_TIMEOUT_MS = 10000;
const RESEND_ENDPOINT = 'https://api.resend.com/emails';

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const BLOCKED_EMAIL_DOMAIN_RE = /(^|\.)(example|test|teste|invalid|localhost|local|10minutemail|guerrillamail|mailinator|tempmail|temp-mail|yopmail|maildrop|throwawaymail|getnada|sharklasers|trashmail|fakeinbox|dispostable|mailnesia|moakt|mintemail|emailondeck)(\.|$)/i;

/** @type {Map<string, number[]>} */
const rateLimitBuckets = new Map();

class ApiError extends Error {
    constructor(status, code, message) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
    }
}

function isPlainObject(value) {
    return (
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        Object.prototype.toString.call(value) === '[object Object]'
    );
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => {
        switch (character) {
            case '&': return '&amp;';
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '"': return '&quot;';
            case "'": return '&#39;';
            default: return character;
        }
    });
}

function normalizeAddress(value) {
    const text = String(value || '').trim();
    const match = text.match(/<([^<>]+)>/);
    return (match ? match[1] : text).trim();
}

function isValidEmail(value) {
    const email = String(value || '').trim();
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) return false;

    const at = email.lastIndexOf('@');
    if (at <= 0 || at === email.length - 1) return false;

    const local = email.slice(0, at);
    const domain = email.slice(at + 1).toLowerCase();

    if (local.length > 64) return false;
    if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
    if (domain.length > 253) return false;
    if (BLOCKED_EMAIL_DOMAIN_RE.test(domain)) return false;

    const tld = domain.slice(domain.lastIndexOf('.') + 1);
    return /^[a-z]{2,24}$/.test(tld);
}

function isValidPhone(value) {
    const phone = String(value || '').trim();
    if (!/^\(\d{2}\) (?:9\d{4}|\d{4})-\d{4}$/.test(phone)) return false;

    const digits = phone.replace(/\D/g, '');
    if (digits.length !== 10 && digits.length !== 11) return false;

    const ddd = Number(digits.slice(0, 2));
    return Number.isInteger(ddd) && ddd >= 11 && ddd <= 99;
}

function readTextField(input, field, label, options = {}) {
    const { required = false, min = 0, max = Number.POSITIVE_INFINITY } = options;
    const raw = input[field];

    if (raw === undefined || raw === null) {
        return required
            ? { value: '', error: `${label} é obrigatório.` }
            : { value: '' };
    }

    if (typeof raw !== 'string') {
        return { value: '', error: `${label} deve ser texto.` };
    }

    const value = raw.trim();

    if (required && value.length === 0) {
        return { value: '', error: `${label} é obrigatório.` };
    }
    if (value.length > 0 && value.length < min) {
        return { value, error: `${label} deve ter pelo menos ${min} caracteres.` };
    }
    if (value.length > max) {
        return { value, error: `${label} deve ter no máximo ${max} caracteres.` };
    }

    return { value };
}

function validatePayload(input) {
    const errors = [];

    const name = readTextField(input, 'name', 'Nome', { required: true, min: 2, max: 100 });
    if (name.error) errors.push({ field: 'name', message: name.error });

    const email = readTextField(input, 'email', 'E-mail', { required: true, min: 5, max: 254 });
    if (email.error) {
        errors.push({ field: 'email', message: email.error });
    } else if (!isValidEmail(email.value)) {
        errors.push({ field: 'email', message: 'Informe um e-mail válido.' });
    }

    const phone = readTextField(input, 'phone', 'Telefone', { max: 30 });
    if (phone.error) {
        errors.push({ field: 'phone', message: phone.error });
    } else if (phone.value.length > 0 && !isValidPhone(phone.value)) {
        errors.push({ field: 'phone', message: 'Informe um telefone válido com DDD.' });
    }

    const subject = readTextField(input, 'subject', 'Assunto', { max: 120 });
    if (subject.error) errors.push({ field: 'subject', message: subject.error });

    const message = readTextField(input, 'message', 'Mensagem', { required: true, min: 10, max: 5000 });
    if (message.error) errors.push({ field: 'message', message: message.error });

    if (input.consent !== true) {
        errors.push({ field: 'consent', message: 'É necessário autorizar o contato.' });
    }

    return {
        data: {
            name: name.value,
            email: email.value,
            phone: phone.value,
            subject: subject.value,
            message: message.value,
        },
        errors,
    };
}

function isHoneypotFilled(input) {
    const value = input.website;
    if (value === undefined || value === null) return false;
    if (typeof value !== 'string') return true;
    return value.trim().length > 0;
}

function isJsonContentType(headerValue) {
    return /^application\/json(?:\s*;|$)/i.test(headerValue || '');
}

function getClientIp(request) {
    const cfIp = request.headers.get('cf-connecting-ip');
    if (cfIp && cfIp.trim()) return cfIp.trim();
    const forwarded = request.headers.get('x-forwarded-for');
    if (forwarded) {
        const first = forwarded.split(',')[0].trim();
        if (first) return first.startsWith('::ffff:') ? first.slice(7) : first;
    }
    return 'unknown';
}

// Rate-limit em memória por isolate: 20 requisições por IP a cada 10 minutos.
// Em edge/serverless o estado é por instância; ver limitações na documentação.
function checkRateLimit(ip) {
    const now = Date.now();
    const previous = rateLimitBuckets.get(ip) || [];
    const active = previous.filter((timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS);

    if (active.length >= RATE_LIMIT_MAX) {
        const retryAfter = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - active[0])) / 1000));
        rateLimitBuckets.set(ip, active);
        return { allowed: false, retryAfter };
    }

    active.push(now);
    rateLimitBuckets.set(ip, active);

    if (rateLimitBuckets.size > RATE_LIMIT_MAX_KEYS) {
        const oldestKey = rateLimitBuckets.keys().next().value;
        if (oldestKey !== undefined) rateLimitBuckets.delete(oldestKey);
    }

    return { allowed: true };
}

async function parseJsonBody(request) {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
        throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'O corpo da requisição excede 20 KB.');
    }
    if (!text.trim()) {
        throw new ApiError(400, 'EMPTY_BODY', 'Envie um objeto JSON com os dados do contato.');
    }

    let parsed;
    try {
        parsed = JSON.parse(text.replace(/^﻿/, ''));
    } catch {
        throw new ApiError(400, 'INVALID_JSON', 'JSON inválido.');
    }

    if (!isPlainObject(parsed)) {
        throw new ApiError(400, 'INVALID_JSON', 'O corpo deve ser um objeto JSON.');
    }

    return parsed;
}

function readEmailConfig(env) {
    const apiKey = String(env?.RESEND_API_KEY || '').trim();
    const toRaw = String(env?.CONTACT_TO_EMAIL || 'miplace@miplace.ind.br').trim();
    const from = String(env?.CONTACT_FROM_EMAIL || '').trim();

    if (!apiKey || !toRaw || !from) return null;
    if (/[\r\n]/.test(toRaw) || /[\r\n]/.test(from)) return null;

    const to = toRaw
        .split(',')
        .map((address) => address.trim())
        .filter(Boolean);

    if (to.length === 0) return null;
    if (!to.every((address) => isValidEmail(normalizeAddress(address)))) return null;
    if (!isValidEmail(normalizeAddress(from))) return null;

    return { apiKey, to, from };
}

// Valores do <select> do formulário → como aparecem no e-mail.
const SUBJECT_LABELS = new Map([
    ['general', 'Geral'],
    ['sales', 'Vendas'],
    ['partnerships', 'Parcerias'],
    ['press', 'Imprensa'],
    ['careers', 'Carreiras'],
    ['privacy', 'Privacidade'],
    ['accessibility', 'Acessibilidade'],
]);

const DATE_FORMAT = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
});

function buildEmail(data) {
    const resolvedSubject = SUBJECT_LABELS.get(data.subject) || data.subject || 'Contato pelo site';
    const subject = `[Site Miplace] ${resolvedSubject}`
        .replace(/[\r\n]+/g, ' ')
        .slice(0, 180);
    const receivedAt = `${DATE_FORMAT.format(new Date()).replace(', ', ' às ')} (horário de Brasília)`;

    const lines = [
        `Nome: ${data.name}`,
        `E-mail: ${data.email}`,
        data.phone ? `Telefone: ${data.phone}` : null,
        `Assunto: ${resolvedSubject}`,
        '',
        'Mensagem:',
        data.message,
        '',
        'Consentimento LGPD: sim',
        `Recebido em: ${receivedAt}`,
    ].filter((line) => line !== null);

    const rows = [
        ['Nome', data.name],
        ['E-mail', data.email],
        ...(data.phone ? [['Telefone', data.phone]] : []),
        ['Assunto', resolvedSubject],
        ['Recebido em', receivedAt],
    ]
        .map(([label, value]) => (
            `<tr><th align="left" style="padding:4px 12px 4px 0;vertical-align:top;">${escapeHtml(label)}</th>` +
            `<td style="padding:4px 0;">${escapeHtml(value)}</td></tr>`
        ))
        .join('');

    const html = `<div style="font-family:Arial,sans-serif;font-size:14px;color:#141414;line-height:1.5;">
  <h2 style="font-size:18px;margin:0 0 16px;">Novo contato pelo site</h2>
  <table style="border-collapse:collapse;">${rows}</table>
  <p style="margin:16px 0 4px;"><strong>Mensagem</strong></p>
  <div style="white-space:pre-wrap;border-left:3px solid #8c1d1d;padding-left:12px;">${escapeHtml(data.message)}</div>
  <p style="margin-top:16px;color:#79736b;font-size:12px;">Consentimento LGPD registrado no envio.</p>
</div>`;

    return { subject, text: lines.join('\n'), html };
}

async function sendEmail(config, data) {
    const email = buildEmail(data);
    const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(EMAIL_TIMEOUT_MS)
        : undefined;

    const response = await fetch(RESEND_ENDPOINT, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${config.apiKey}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from: config.from,
            to: config.to,
            subject: email.subject,
            text: email.text,
            html: email.html,
            reply_to: data.email,
        }),
        signal,
    });

    if (!response.ok) {
        const error = new Error('Resend request failed');
        error.status = response.status;
        throw error;
    }
}

function jsonResponse(status, payload, extraHeaders = {}) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store, max-age=0',
            'X-Content-Type-Options': 'nosniff',
            ...extraHeaders,
        },
    });
}

/**
 * @param {{ request: Request, env?: Record<string, string | undefined> }} context
 * @returns {Promise<Response>}
 */
export async function onRequestPost(context) {
    const { request } = context;
    const env = context.env || {};
    try {
        if (!isJsonContentType(request.headers.get('content-type'))) {
            return jsonResponse(415, {
                ok: false,
                code: 'UNSUPPORTED_MEDIA_TYPE',
                message: 'Envie o corpo como application/json.',
            });
        }

        const rateLimit = checkRateLimit(getClientIp(request));
        if (!rateLimit.allowed) {
            return jsonResponse(429, {
                ok: false,
                code: 'RATE_LIMITED',
                message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
            }, {
                'Retry-After': String(rateLimit.retryAfter),
                'X-RateLimit-Limit': String(RATE_LIMIT_MAX),
                'X-RateLimit-Remaining': '0',
            });
        }

        const input = await parseJsonBody(request);

        // Honeypot: resposta de sucesso para não ensinar o bot, sem envio real.
        if (isHoneypotFilled(input)) {
            return jsonResponse(200, { ok: true, code: 'OK' });
        }

        const validation = validatePayload(input);
        if (validation.errors.length > 0) {
            return jsonResponse(400, {
                ok: false,
                code: 'VALIDATION_ERROR',
                message: 'Revise os campos informados.',
                errors: validation.errors,
            });
        }

        const config = readEmailConfig(env);
        if (!config) {
            console.warn('[contact] email not configured');
            return jsonResponse(503, {
                ok: false,
                code: 'EMAIL_NOT_CONFIGURED',
                message: 'Envio por e-mail indisponível. Fale conosco pelo WhatsApp.',
            });
        }

        try {
            await sendEmail(config, validation.data);
        } catch (error) {
            if (error && error.name === 'TimeoutError') {
                console.error('[contact] resend timeout');
                return jsonResponse(504, {
                    ok: false,
                    code: 'EMAIL_TIMEOUT',
                    message: 'O envio demorou mais que o esperado. Tente novamente ou use o WhatsApp.',
                });
            }

            const providerStatus = error && error.status ? error.status : 'network';
            console.error('[contact] resend failed', providerStatus);
            return jsonResponse(502, {
                ok: false,
                code: 'EMAIL_SEND_FAILED',
                message: 'Não foi possível enviar o e-mail agora. Tente novamente ou use o WhatsApp.',
            });
        }

        console.info('[contact] email sent');
        return jsonResponse(200, { ok: true, code: 'SENT' });
    } catch (error) {
        if (error instanceof ApiError) {
            return jsonResponse(error.status, {
                ok: false,
                code: error.code,
                message: error.message,
            });
        }

        const errorName = error && typeof error === 'object' && 'name' in error
            ? String(error.name)
            : 'Error';
        console.error('[contact] internal error', errorName);
        return jsonResponse(500, {
            ok: false,
            code: 'INTERNAL_ERROR',
            message: 'Não foi possível processar a solicitação.',
        });
    }
}

/**
 * @param {{ request: Request }} context
 * @returns {Promise<Response>}
 */
export async function onRequest(context) {
    if (context.request.method === 'POST') return onRequestPost(context);
    return jsonResponse(405, {
        ok: false,
        code: 'METHOD_NOT_ALLOWED',
        message: 'Use POST para enviar o formulário.',
    }, { Allow: 'POST' });
}

export const _test = {
    isValidEmail,
    isValidPhone,
    validatePayload,
    buildEmail,
    readEmailConfig,
};
