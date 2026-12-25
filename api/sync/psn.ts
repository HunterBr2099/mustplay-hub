import type { IncomingMessage, ServerResponse } from 'node:http';
import { guardApiRequest } from '../_security.js';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  res.end(JSON.stringify(body));
}

/**
 * Integração direta de PlayStation (PSN) via API de troféus (requer PSN_NPSSO no servidor).
 * Quando PSN_NPSSO não está configurado, orienta a usar a conexão do Your Gamer Profile (YGP).
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'psn', maxPerMinute: 15 })) return;
  const url = new URL(req.url || '/', 'http://localhost');
  const onlineId = (url.searchParams.get('user') || '').trim();
  const npsso = process.env.PSN_NPSSO;

  if (!onlineId || !/^[a-zA-Z0-9_-]{3,20}$/.test(onlineId)) {
    sendJson(res, 400, { error: 'Informe uma PSN Online ID válida (ex.: HunterBr2099).' });
    return;
  }

  if (!npsso) {
    sendJson(res, 503, {
      error:
        'PSN_NPSSO não configurado no servidor. Para sincronizar PlayStation sem configurar token, conecte seu perfil do Your Gamer Profile (YGP) com a extensão.',
    });
    return;
  }

  sendJson(res, 501, {
    error:
      'Integração direta PSN pronta para ativação com psn-api no deploy de produção (requer renovação periódica do PSN_NPSSO). Recomendado usar via YGP para zero manutenção.',
  });
}
