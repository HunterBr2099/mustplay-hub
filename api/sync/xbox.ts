import type { IncomingMessage, ServerResponse } from 'node:http';
import { detectHubGamesFromAchievements, isKnownAchievementHubTitle, type UnlockedAchievement } from '../_hubAchievements.js';
import { guardApiRequest } from '../_security.js';

interface OpenXblTitle {
  titleId?: string;
  name?: string;
  achievement?: {
    progressPercentage?: number;
    currentAchievements?: number;
  };
}

interface OpenXblAchievementItem {
  name?: string;
  description?: string;
  progressState?: string;
}

interface OpenXblTitleAchievementsResponse {
  achievements?: OpenXblAchievementItem[];
  content?: {
    achievements?: OpenXblAchievementItem[];
  };
}

interface OpenXblProfileResponse {
  content?: {
    profileUsers?: Array<{ id?: string }>;
    people?: Array<{ xuid?: string; gamertag?: string }>;
  };
  profileUsers?: Array<{ id?: string }>;
  people?: Array<{ xuid?: string; gamertag?: string }>;
}

interface OpenXblTitlesResponse {
  code?: number;
  message?: string;
  description?: string;
  content?: {
    titles?: OpenXblTitle[];
    limitType?: string;
    description?: string;
  };
  titles?: OpenXblTitle[];
}

function sendJson(res: ServerResponse, status: number, body: unknown, cacheable = false): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    cacheable ? 's-maxage=1800, stale-while-revalidate=3600' : 'no-store',
  );
  res.end(JSON.stringify(body));
}

async function resolveXuid(gamertag: string, apiKey: string): Promise<string | null> {
  const headers = {
    'X-Authorization': apiKey,
    Accept: 'application/json',
    'Accept-Language': 'en-US',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  };

  // Gamertags modernas com "#" (ex.: HunterBr#1991) costumam ser indexadas sem "#" na Xbox Live API
  const candidates = Array.from(
    new Set([gamertag.replace(/#/g, ''), gamertag].map((s) => s.trim()).filter(Boolean)),
  );

  for (const candidate of candidates) {
    // Endpoint principal /api/v2/search/{gt} (evita rate limit global de /friends/search)
    const searchResp = await fetch(
      `https://xbl.io/api/v2/search/${encodeURIComponent(candidate)}`,
      { headers },
    );
    if (searchResp.ok) {
      const sData = (await searchResp.json()) as OpenXblProfileResponse;
      const people = sData.content?.people ?? sData.people ?? [];
      const exact = people.find(
        (p) => (p.gamertag || '').replace(/#/g, '').toLowerCase() === candidate.toLowerCase(),
      );
      const xuid = exact?.xuid ?? people[0]?.xuid;
      if (xuid) return xuid;
    }

    const resp = await fetch(
      `https://xbl.io/api/v2/friends/search?gt=${encodeURIComponent(candidate)}`,
      { headers },
    );
    if (!resp.ok) continue;
    const data = (await resp.json()) as OpenXblProfileResponse;
    const users = data.content?.profileUsers ?? data.profileUsers ?? [];
    const xuid = users[0]?.id;
    if (xuid) return xuid;
  }

  return null;
}

function extractXboxGamertag(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, '');
  const queryMatch = cleaned.match(/[?&]gamertag=([^&#]+)/i);
  if (queryMatch?.[1]) return decodeURIComponent(queryMatch[1]).trim();
  const userPathMatch = cleaned.match(/xbox\.com\/(?:[^/]+\/)?(?:play\/)?user\/([^/?#]+)/i);
  if (userPathMatch?.[1]) return decodeURIComponent(userPathMatch[1]).trim();
  return cleaned;
}

/**
 * Integração direta de Xbox via OpenXBL (requer OPENXBL_API_KEY gratuita no servidor).
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'xbox', maxPerMinute: 12 })) return;
  const url = new URL(req.url || '/', 'http://localhost');
  const gamertag = extractXboxGamertag(url.searchParams.get('user') || '');
  const apiKey = process.env.OPENXBL_API_KEY;

  if (!gamertag || gamertag.length < 2 || gamertag.length > 32) {
    sendJson(res, 400, { error: 'Informe uma Gamertag do Xbox válida.' });
    return;
  }

  if (!apiKey) {
    sendJson(res, 503, {
      error:
        'OPENXBL_API_KEY não configurada no servidor. Configure a chave gratuita da OpenXBL no deploy ou sincronize via Your Gamer Profile (YGP).',
    });
    return;
  }

  try {
    const xuid = await resolveXuid(gamertag, apiKey);
    if (!xuid) {
      sendJson(res, 404, { error: 'Gamertag não encontrada ou perfil privado no Xbox.' });
      return;
    }

    const titlesResp = await fetch(
      `https://xbl.io/api/v2/achievements/player/${encodeURIComponent(xuid)}`,
      {
        headers: {
          'X-Authorization': apiKey,
          Accept: 'application/json',
          'Accept-Language': 'en-US',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      },
    );
    if (!titlesResp.ok) {
      sendJson(res, titlesResp.status, { error: 'Não foi possível ler o histórico de jogos do Xbox.' });
      return;
    }

    const titlesData = (await titlesResp.json()) as OpenXblTitlesResponse;
    const rawTitlesArray = titlesData.content?.titles ?? titlesData.titles;
    if (
      titlesData.code === 429 ||
      titlesData.content?.limitType === 'Rate' ||
      !Array.isArray(rawTitlesArray)
    ) {
      sendJson(res, 429, {
        error:
          'Limite temporário da API gratuita do Xbox (OpenXBL) atingido. Aguarde alguns minutos ou sincronize seus jogos do Xbox pelo YGP / Exophase.',
      });
      return;
    }

    const allTitles = rawTitlesArray;
    const baseTitles = allTitles
      .filter((t) => t.name && ((t.achievement?.progressPercentage ?? 0) >= 35 || (t.achievement?.currentAchievements ?? 0) >= 10))
      .map((t) => t.name as string);

    // Inspeciona conquistas de hubs/coletâneas (ex.: Call of Duty HQ -> Black Ops 6 / MWII / MWIII, Halo MCC)
    const hubTitles = allTitles.filter(
      (t) => t.name && t.titleId && isKnownAchievementHubTitle(t.name) && (t.achievement?.currentAchievements ?? 0) > 0,
    );
    const detectedHubGames: string[] = [];
    const xblHeaders = {
      'X-Authorization': apiKey,
      Accept: 'application/json',
      'Accept-Language': 'en-US',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    };

    for (const hub of hubTitles.slice(0, 2)) {
      try {
        const achResp = await fetch(
          `https://xbl.io/api/v2/achievements/player/${encodeURIComponent(xuid)}/${encodeURIComponent(hub.titleId as string)}`,
          { headers: xblHeaders },
        );
        if (!achResp.ok) continue;
        const achData = (await achResp.json()) as OpenXblTitleAchievementsResponse;
        const rawAchs = achData.achievements ?? achData.content?.achievements ?? [];
        const unlocked: UnlockedAchievement[] = rawAchs
          .filter((a) => String(a.progressState || '').toLowerCase() === 'achieved')
          .map((a) => ({ name: a.name, description: a.description }));
        detectedHubGames.push(...detectHubGamesFromAchievements(hub.name as string, unlocked));
      } catch {
        // Ignora erro pontual de leitura de conquistas de um hub
      }
    }

    const titles = Array.from(new Set([...baseTitles, ...detectedHubGames]));

    sendJson(
      res,
      200,
      {
        source: 'xbox',
        user: gamertag,
        xuid,
        total: titles.length,
        titles,
      },
      titles.length > 0,
    );
  } catch {
    sendJson(res, 502, { error: 'Erro ao consultar a API do Xbox (OpenXBL).' });
  }
}
