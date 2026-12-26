import type { IncomingMessage, ServerResponse } from 'node:http';
import { guardApiRequest } from '../_security.js';

const YGP_BASE = 'https://yourgamerprofile.com/trpc';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface YgpGameItem {
  title?: string;
  platform?: string;
  subPlatform?: string | null;
  playtimeMinutes?: number | null;
  progress?: number | null;
}

interface YgpGamesResponse {
  result?: {
    data?: {
      items?: YgpGameItem[];
      nextCursor?: number | null;
      tabCounts?: Record<string, number>;
    };
  };
}

interface YgpProfileResponse {
  result?: {
    data?: {
      name?: string;
      username?: string;
      image?: string | null;
    };
  };
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  res.end(JSON.stringify(body));
}

export function extractYgpUsername(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const urlMatch = cleaned.match(/yourgamerprofile\.com\/([^/?#]+)/i);
  const candidate = urlMatch ? urlMatch[1] : cleaned.replace(/^@/, '').replace(/\/+$/, '');
  if (!candidate || !/^[a-zA-Z0-9_.-]{2,64}$/.test(candidate)) return null;
  return candidate;
}

async function fetchTrpc<T>(procedure: string, input: Record<string, unknown>): Promise<T> {
  const encoded = encodeURIComponent(JSON.stringify(input));
  const resp = await fetch(`${YGP_BASE}/${procedure}?input=${encoded}`, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
      Referer: 'https://yourgamerprofile.com/',
    },
  });
  if (!resp.ok) {
    throw new Error(`YGP HTTP ${resp.status}`);
  }
  return (await resp.json()) as T;
}

export async function fetchYgpFinishedGames(username: string): Promise<{
  profile: { username: string; name: string; image: string | null };
  tabCounts: Record<string, number>;
  games: Array<{ title: string; platform: string; subPlatform: string | null }>;
  titles: string[];
}> {
  const profileResp = await fetchTrpc<YgpProfileResponse>('profile.getByUsername', { username });
  const profileData = profileResp.result?.data;
  if (!profileData?.username) {
    throw new Error('NOT_FOUND');
  }

  const allGames: Array<{ title: string; platform: string; subPlatform: string | null }> = [];
  let tabCounts: Record<string, number> = {};
  const maxPages = 25; // Até 1.250 jogos zerados por aba

  for (const tabName of ['finished', 'completed']) {
    let cursor: number | undefined = undefined;
    for (let page = 0; page < maxPages; page++) {
      const payload: Record<string, unknown> = {
        username: profileData.username,
        tab: tabName,
        limit: 50,
      };
      if (cursor !== undefined) {
        payload.cursor = cursor;
      }

      let resp: YgpGamesResponse;
      try {
        resp = await fetchTrpc<YgpGamesResponse>('profile.getGames', payload);
      } catch {
        break;
      }
      const data = resp.result?.data;
      if (!data) break;

      if (tabName === 'finished' && page === 0 && data.tabCounts) {
        tabCounts = data.tabCounts;
      }

      for (const item of data.items ?? []) {
        const title = (item.title || '').trim();
        if (!title) continue;
        allGames.push({
          title,
          platform: item.platform || '',
          subPlatform: item.subPlatform ?? null,
        });
      }

      if (data.nextCursor === null || data.nextCursor === undefined) {
        break;
      }
      cursor = data.nextCursor;
    }
  }

  const uniqueTitles = Array.from(new Set(allGames.map((g) => g.title)));

  return {
    profile: {
      username: profileData.username,
      name: profileData.name || profileData.username,
      image: profileData.image ?? null,
    },
    tabCounts,
    games: allGames,
    titles: uniqueTitles,
  };
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'ygp', maxPerMinute: 15 })) return;
  const url = new URL(req.url || '/', 'http://localhost');
  const rawProfile = url.searchParams.get('profile') || url.searchParams.get('url') || '';
  const username = extractYgpUsername(rawProfile);

  if (!username) {
    sendJson(res, 400, {
      error: 'Informe o link completo do perfil no Your Gamer Profile (ex.: https://yourgamerprofile.com/Hunter).',
    });
    return;
  }

  try {
    const result = await fetchYgpFinishedGames(username);
    sendJson(res, 200, {
      source: 'ygp',
      profile: result.profile,
      tabCounts: result.tabCounts,
      total: result.titles.length,
      titles: result.titles,
      games: result.games,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') {
      sendJson(res, 404, { error: 'Perfil do Your Gamer Profile não encontrado. Verifique se o link está correto e público.' });
      return;
    }
    sendJson(res, 502, {
      error: 'Não foi possível ler o perfil do Your Gamer Profile agora. Verifique se o perfil está público e tente novamente.',
    });
  }
}
