import type { IncomingMessage, ServerResponse } from 'node:http';
import { guardApiRequest } from '../_security.js';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  res.end(JSON.stringify(body));
}

function extractGogUsername(raw: string): string | null {
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (!cleaned) return null;
  const match = cleaned.match(/gog\.com\/u\/([^/?#]+)/i);
  const candidate = match ? match[1] : cleaned.replace(/^@/, '');
  return /^[a-zA-Z0-9_.-]{2,64}$/.test(candidate) ? candidate : null;
}

interface GogGameItem {
  game?: { title?: string };
  stats?: Record<
    string,
    {
      playtime?: number;
      achievementsPercentage?: number;
    }
  >;
}

interface GogStatsResponse {
  pages?: number;
  _embedded?: {
    items?: GogGameItem[];
  };
}

/**
 * Lê o perfil público da GOG (https://www.gog.com/u/<usuario>/games/stats)
 * diretamente pelo servidor, funcionando no celular e no desktop sem extensão nem chave de API.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'gog', maxPerMinute: 20 })) return;
  const url = new URL(req.url || '/', 'http://localhost');
  const rawInput = url.searchParams.get('user') || url.searchParams.get('profile') || '';
  const username = extractGogUsername(rawInput);

  if (!username) {
    sendJson(res, 400, {
      error: 'Informe seu usuário ou link público da GOG (ex.: https://www.gog.com/u/seu_usuario).',
    });
    return;
  }

  try {
    const titlesSet = new Set<string>();
    let totalPages = 1;

    for (let page = 1; page <= Math.min(totalPages, 12); page++) {
      const endpoint = `https://www.gog.com/u/${encodeURIComponent(username)}/games/stats?sort=recent_playtime&order=desc&page=${page}`;
      const resp = await fetch(endpoint, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: 'application/json',
        },
      });

      if (resp.status === 404 || resp.status === 403) {
        if (page === 1) {
          sendJson(res, resp.status, {
            error: `Perfil GOG "${username}" não encontrado ou está privado. Deixe "Atividades e jogos" público nas configurações da GOG.`,
          });
          return;
        }
        break;
      }

      if (!resp.ok) {
        if (page === 1) {
          sendJson(res, resp.status, { error: `GOG retornou HTTP ${resp.status}.` });
          return;
        }
        break;
      }

      const data = (await resp.json()) as GogStatsResponse;
      if (typeof data.pages === 'number' && data.pages > 0) {
        totalPages = data.pages;
      }

      const items = data._embedded?.items ?? [];
      if (items.length === 0) break;

      for (const item of items) {
        const title = item.game?.title?.trim();
        if (!title) continue;
        const statValues = Object.values(item.stats ?? {});
        const maxPct = Math.max(0, ...statValues.map((s) => Number(s.achievementsPercentage ?? 0)));
        const maxPlaytime = Math.max(0, ...statValues.map((s) => Number(s.playtime ?? 0)));
        // Conta como concluído se tiver 25%+ de conquistas ou 4h+ (240 min) jogados na GOG
        if (maxPct >= 25 || maxPlaytime >= 240) {
          titlesSet.add(title);
        }
      }
    }

    const titles = Array.from(titlesSet);
    sendJson(res, 200, {
      ok: true,
      source: 'gog',
      profile: { username, name: username },
      total: titles.length,
      titles,
    });
  } catch {
    sendJson(res, 502, { error: 'Falha ao consultar o perfil público da GOG.' });
  }
}
