import type { IncomingMessage, ServerResponse } from 'node:http';
import { guardApiRequest } from './_security.js';

function sendJson(res: ServerResponse, status: number, body: unknown, cacheSeconds = 21600): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', `s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 4}`);
  res.end(JSON.stringify(body));
}

export interface FreeToGameItem {
  id: number;
  title: string;
  thumbnail: string;
  short_description: string;
  game_url: string;
  genre: string;
  platform: string;
  publisher: string;
  developer: string;
  release_date: string;
  freetogame_profile_url: string;
}

/**
 * Proxy cacheado para a FreeToGame API (100% grátis, sem chave).
 * Evita problemas de CORS no navegador e mantém cache de 6 horas na Edge da Vercel.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'freetogame', maxPerMinute: 30 })) return;

  const url = new URL(req.url || '/', 'http://localhost');
  const platform = url.searchParams.get('platform') || 'all';
  const sortBy = url.searchParams.get('sort-by') || 'popularity';

  const allowedPlatforms = new Set(['all', 'pc', 'browser']);
  const allowedSorts = new Set(['popularity', 'release-date', 'alphabetical', 'relevance']);

  const safePlat = allowedPlatforms.has(platform) ? platform : 'all';
  const safeSort = allowedSorts.has(sortBy) ? sortBy : 'popularity';

  try {
    const endpoint = `https://www.freetogame.com/api/games?platform=${safePlat}&sort-by=${safeSort}`;
    const resp = await fetch(endpoint, {
      headers: {
        'User-Agent': 'MustPlayHub/1.0 (+https://mustplay-hub.vercel.app)',
        Accept: 'application/json',
      },
    });
    if (!resp.ok) {
      sendJson(res, resp.status, { error: `FreeToGame retornou HTTP ${resp.status}.` }, 60);
      return;
    }
    const items = (await resp.json()) as FreeToGameItem[];
    sendJson(res, 200, { ok: true, total: items.length, items }, 21600);
  } catch {
    sendJson(res, 502, { error: 'Falha ao consultar a FreeToGame API.' }, 60);
  }
}
