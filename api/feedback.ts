import type { IncomingMessage, ServerResponse } from 'node:http';
import { guardApiRequest } from './_security.js';

interface FeedbackPayload {
  category?: string;
  message?: string;
  contact?: string;
  pageUrl?: string;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += String(chunk);
      if (data.length > 16_384) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
      }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'feedback', maxPerMinute: 5, requireOrigin: true })) {
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Use POST para enviar feedback.' });
    return;
  }

  let parsed: FeedbackPayload;
  try {
    const raw = await readBody(req);
    parsed = JSON.parse(raw) as FeedbackPayload;
  } catch {
    sendJson(res, 400, { error: 'Corpo JSON inválido.' });
    return;
  }

  const message = (parsed.message || '').trim();
  const category = (parsed.category || 'Sugestão').trim().slice(0, 60);
  const contact = (parsed.contact || 'Anônimo').trim().slice(0, 100);

  if (message.length < 5) {
    sendJson(res, 400, { error: 'Escreva uma mensagem com pelo menos 5 caracteres.' });
    return;
  }

  const webhookUrl = process.env.DISCORD_FEEDBACK_WEBHOOK_URL;
  if (!webhookUrl) {
    if (process.env.VERCEL === '1' || process.env.NODE_ENV === 'production') {
      sendJson(res, 503, {
        ok: false,
        error:
          'O envio direto está indisponível no momento. Abra uma issue diretamente em https://github.com/HunterBr2099/mustplay-hub/issues.',
      });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      deliveredTo: 'local-dev',
      note: 'Modo desenvolvimento local: mensagem registrada apenas no histórico deste navegador.',
    });
    return;
  }

  try {
    const discordResp = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        embeds: [
          {
            title: `Novo Feedback - ${category}`,
            description: message.slice(0, 1900),
            color: 3901635,
            fields: [
              { name: 'Contato', value: contact || 'Anônimo', inline: true },
              { name: 'Origem', value: (parsed.pageUrl || 'Must-Play Hub').slice(0, 200), inline: true },
            ],
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });

    if (!discordResp.ok) {
      sendJson(res, 502, { error: 'Falha ao encaminhar o feedback para o Discord.' });
      return;
    }

    sendJson(res, 200, { ok: true, deliveredTo: 'discord' });
  } catch {
    sendJson(res, 502, { error: 'Erro de rede ao enviar o feedback.' });
  }
}
