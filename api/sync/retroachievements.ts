import type { IncomingMessage, ServerResponse } from 'node:http';
import { guardApiRequest } from '../_security.js';

interface RaAward {
  AwardType?: string;
  Title?: string;
  ConsoleName?: string;
}

interface RaCompletionGame {
  Title?: string;
  ConsoleName?: string;
  HighestAwardKind?: string | null;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  res.end(JSON.stringify(body));
}

function extractRaUsername(raw: string): string | null {
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (!cleaned) return null;
  const urlMatch = cleaned.match(/retroachievements\.org\/user\/([^/?#]+)/i);
  const candidate = urlMatch ? urlMatch[1] : cleaned.replace(/^@/, '');
  return /^[a-zA-Z0-9_-]{2,40}$/.test(candidate) ? candidate : null;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'ra', maxPerMinute: 20 })) return;
  const url = new URL(req.url || '/', 'http://localhost');
  const rawInput = url.searchParams.get('user') || url.searchParams.get('profile') || '';
  const user = extractRaUsername(rawInput);
  const apiKey = process.env.RA_API_KEY;

  if (!apiKey) {
    sendJson(res, 503, {
      error: 'RA_API_KEY não configurada no servidor. Configure a chave gratuita do RetroAchievements nas variáveis de ambiente.',
    });
    return;
  }

  if (!user) {
    sendJson(res, 400, {
      error: 'Informe o link do seu perfil no RetroAchievements (ex.: https://retroachievements.org/user/Hunter2099).',
    });
    return;
  }

  try {
    const resp = await fetch(
      `https://retroachievements.org/API/API_GetUserCompletionProgress.php?u=${encodeURIComponent(user)}&y=${encodeURIComponent(apiKey)}&c=500`,
    );
    if (!resp.ok) {
      sendJson(res, resp.status, { error: 'Não foi possível ler o perfil no RetroAchievements.' });
      return;
    }

    const data = (await resp.json()) as { Results?: RaCompletionGame[]; VisibleUserAwards?: RaAward[] };
    const beaten = (data.Results ?? [])
      .filter((g) => g.Title && g.HighestAwardKind && /beaten|completed|mastered/i.test(g.HighestAwardKind))
      .map((g) => ({
        name: g.Title as string,
        console: g.ConsoleName ?? '',
        award: g.HighestAwardKind ?? '',
      }));

    sendJson(res, 200, {
      source: 'retroachievements',
      user,
      total: beaten.length,
      titles: beaten.map((g) => g.name),
      games: beaten,
    });
  } catch {
    sendJson(res, 502, { error: 'Erro ao consultar a API do RetroAchievements.' });
  }
}
