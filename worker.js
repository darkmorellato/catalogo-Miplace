// ============================================================
// worker.js — Cloudflare Worker do site
// Os arquivos de dist/ são servidos direto pelo binding de assets
// (com os headers de _headers). Só o que não é arquivo chega aqui.
// ============================================================
import { onRequest } from './functions/api/contact.js';

export default {
    fetch(request, env) {
        if (new URL(request.url).pathname === '/api/contact') {
            return onRequest({ request, env });
        }
        return env.ASSETS.fetch(request);
    },
};
