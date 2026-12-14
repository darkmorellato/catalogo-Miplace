// ============================================================
// worker.js — Cloudflare Worker do site
// Os arquivos de dist/ são servidos direto pelo binding de assets
// (com os headers de _headers). Passam por aqui a API e a mídia:
// os assets ignoram Range, e Safari/iPhone exigem resposta 206
// para tocar áudio e vídeo.
// Toda rota atendida aqui precisa estar em run_worker_first
// (wrangler.toml).
// ============================================================
import { onRequest } from './functions/api/contact.js';

/**
 * Devolve só o trecho pedido. Sem Range (ou em formato não suportado),
 * entrega o arquivo inteiro.
 * @param {Request} request
 * @param {{ ASSETS: { fetch: (r: Request) => Promise<Response> } }} env
 * @returns {Promise<Response>}
 */
async function serveMedia(request, env) {
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
    if (request.method !== 'GET' || !range || (!range[1] && !range[2])) {
        return env.ASSETS.fetch(request);
    }

    // Pedido limpo: com If-None-Match o binding responderia 304 sem corpo.
    const asset = await env.ASSETS.fetch(new Request(request.url));
    if (asset.status !== 200) return asset;

    const body = await asset.arrayBuffer();
    const size = body.byteLength;
    const [, from, to] = range;
    const start = from ? Number(from) : Math.max(size - Number(to), 0);
    const end = from && to ? Math.min(Number(to), size - 1) : size - 1;

    const headers = new Headers(asset.headers);
    headers.set('accept-ranges', 'bytes');
    if (start > end) {
        headers.set('content-range', `bytes */${size}`);
        headers.delete('content-length');
        return new Response(null, { status: 416, headers });
    }
    headers.set('content-range', `bytes ${start}-${end}/${size}`);
    headers.set('content-length', String(end - start + 1));
    return new Response(body.slice(start, end + 1), { status: 206, headers });
}

export default {
    fetch(request, env) {
        const { pathname } = new URL(request.url);
        if (pathname === '/api/contact') return onRequest({ request, env });
        if (pathname.startsWith('/audio/') || pathname.startsWith('/videos/')) {
            return serveMedia(request, env);
        }
        return env.ASSETS.fetch(request);
    },
};
