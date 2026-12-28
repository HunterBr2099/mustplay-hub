import type { IncomingMessage, ServerResponse } from 'node:http';
import { detectHubGamesFromAchievements, isKnownAchievementHubTitle, type UnlockedAchievement } from '../_hubAchievements.js';
import { guardApiRequest } from '../_security.js';

interface SteamOwnedGame {
  appid: number;
  name?: string;
  playtime_forever?: number;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  res.end(JSON.stringify(body));
}

function extractSteamInput(raw: string): { type: 'steamid' | 'vanity'; value: string } | null {
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (!cleaned) return null;
  if (/^\d{17}$/.test(cleaned)) return { type: 'steamid', value: cleaned };

  const profileMatch = cleaned.match(/steamcommunity\.com\/profiles\/(\d{17})/i);
  if (profileMatch) return { type: 'steamid', value: profileMatch[1] };

  const vanityMatch = cleaned.match(/steamcommunity\.com\/id\/([^/?#]+)/i);
  if (vanityMatch) return { type: 'vanity', value: vanityMatch[1] };

  if (/^[a-zA-Z0-9_-]{2,64}$/.test(cleaned)) {
    return { type: 'vanity', value: cleaned };
  }
  return null;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'steam', maxPerMinute: 20 })) return;
  const url = new URL(req.url || '/', 'http://localhost');
  const profileParam = url.searchParams.get('profile') || '';
  const apiKey = process.env.STEAM_API_KEY;

  if (!apiKey) {
    sendJson(res, 503, {
      error: 'STEAM_API_KEY não configurada no servidor. Configure a variável de ambiente gratuita da Steam Web API no deploy.',
    });
    return;
  }

  const parsed = extractSteamInput(profileParam);
  if (!parsed) {
    sendJson(res, 400, { error: 'Informe um SteamID64 ou URL pública da Steam (ex.: steamcommunity.com/id/seu_nome).' });
    return;
  }

  try {
    let steamId = parsed.value;
    if (parsed.type === 'vanity') {
      const resolveResp = await fetch(
        `https://api.steampowered.com/ISteamUser/ResolveVanityURL/v1/?key=${encodeURIComponent(apiKey)}&vanityurl=${encodeURIComponent(parsed.value)}`,
      );
      const resolveData = (await resolveResp.json()) as { response?: { success?: number; steamid?: string } };
      if (resolveData.response?.success !== 1 || !resolveData.response.steamid) {
        sendJson(res, 404, { error: 'Perfil Steam não encontrado. Verifique se o nome/URL está correto.' });
        return;
      }
      steamId = resolveData.response.steamid;
    }

    const ownedResp = await fetch(
      `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(apiKey)}&steamid=${encodeURIComponent(steamId)}&include_appinfo=1&include_played_free_games=1`,
    );
    const ownedData = (await ownedResp.json()) as { response?: { games?: SteamOwnedGame[] } };
    const allOwned = ownedData.response?.games;
    if (!allOwned) {
      // A Steam responde 200 com o corpo vazio quando a pessoa esconde a biblioteca
      sendJson(res, 403, {
        error:
          'Sua biblioteca da Steam está privada. Em Perfil › Editar perfil › Privacidade, deixe "Detalhes dos jogos" como público e tente de novo.',
      });
      return;
    }
    const owned = allOwned
      .filter((g) => g.name)
      .map((g) => ({ name: g.name as string, playtimeMinutes: g.playtime_forever ?? 0 }));

    // Inspeciona conquistas de hubs/coletâneas e jogos com DLCs canônicos na Steam em paralelo
    const detectedHubGames: string[] = [];
    const hubGames = allOwned.filter(
      (g) => g.name && isKnownAchievementHubTitle(g.name) && (g.playtime_forever ?? 0) >= 30,
    );
    await Promise.all(
      hubGames.slice(0, 12).map(async (hub) => {
        try {
          const achResp = await fetch(
            `https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/?appid=${hub.appid}&key=${encodeURIComponent(apiKey)}&steamid=${encodeURIComponent(steamId)}&l=english`,
          );
          if (!achResp.ok) return;
          const achData = (await achResp.json()) as {
            playerstats?: {
              achievements?: Array<{ apiname?: string; name?: string; description?: string; achieved?: number }>;
            };
          };
          const unlocked: UnlockedAchievement[] = (achData.playerstats?.achievements ?? [])
            .filter((a) => a.achieved === 1)
            .map((a) => ({ apiName: a.apiname, name: a.name, description: a.description }));
          detectedHubGames.push(...detectHubGamesFromAchievements(hub.name as string, unlocked));
        } catch {
          // Ignora se conquistas do app forem privadas ou indisponíveis
        }
      }),
    );

    // Ter o jogo não é zerar: só as conquistas comprovam o final
    const beaten = Array.from(new Set(detectedHubGames));

    sendJson(res, 200, {
      source: 'steam',
      steamId,
      total: owned.length,
      owned,
      beaten,
      titles: beaten,
    });
  } catch {
    sendJson(res, 502, { error: 'Erro ao consultar a Steam Web API. Tente novamente em instantes.' });
  }
}
