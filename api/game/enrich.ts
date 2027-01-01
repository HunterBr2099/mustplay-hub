import type { IncomingMessage, ServerResponse } from 'node:http';
import { guardApiRequest } from '../_security.js';

function sendJson(res: ServerResponse, status: number, body: unknown, cacheSeconds = 3600): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', `s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 7}`);
  res.end(JSON.stringify(body));
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'MustPlayHub/1.0 (+https://mustplay-hub.vercel.app)',
        Accept: 'application/json',
      },
    });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function cleanGameTitle(raw: string): string {
  return raw
    .replace(/\s*\(\d{4}\)\s*$/g, '')
    .replace(/[™®©]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ==================== 1. CHEAPSHARK API (GRÁTIS, SEM CHAVE) ==================== */
const CHEAPSHARK_STORES: Record<string, string> = {
  '1': 'Steam',
  '2': 'GamersGate',
  '3': 'GreenManGaming',
  '7': 'GOG',
  '8': 'EA App',
  '11': 'Humble Store',
  '13': 'Ubisoft Store',
  '15': 'Fanatical',
  '21': 'WinGameStore',
  '23': 'GameBillet',
  '25': 'Epic Games Store',
  '27': 'Gamesplanet',
  '31': 'Blizzard Shop',
  '35': 'DreamGame',
};

interface CheapSharkSearchRow {
  gameID: string;
  external: string;
  cheapest: string;
  cheapestDealID: string;
}

interface CheapSharkLookup {
  cheapestPriceEver?: { price: string; date: number };
  deals?: Array<{
    storeID: string;
    dealID: string;
    price: string;
    retailPrice: string;
    savings: string;
  }>;
}

async function fetchCheapShark(title: string) {
  const q = encodeURIComponent(title);
  const list = await fetchJsonWithTimeout<CheapSharkSearchRow[]>(
    `https://www.cheapshark.com/api/1.0/games?title=${q}&limit=5`,
  );
  if (!Array.isArray(list) || list.length === 0) return null;

  const lowTarget = title.toLowerCase();
  const best =
    list.find((g) => g.external.toLowerCase() === lowTarget) ||
    list.find((g) => g.external.toLowerCase().includes(lowTarget)) ||
    list[0];

  const lookup = await fetchJsonWithTimeout<CheapSharkLookup>(
    `https://www.cheapshark.com/api/1.0/games?id=${encodeURIComponent(best.gameID)}`,
  );
  const topDeal = lookup?.deals?.[0];

  return {
    gameId: best.gameID,
    matchedTitle: best.external,
    cheapestPriceUsd: topDeal ? Number(topDeal.price) : Number(best.cheapest),
    retailPriceUsd: topDeal ? Number(topDeal.retailPrice) : null,
    savingsPct: topDeal ? Math.round(Number(topDeal.savings)) : 0,
    storeName: topDeal ? CHEAPSHARK_STORES[topDeal.storeID] || `Loja #${topDeal.storeID}` : 'PC',
    dealUrl: `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(topDeal?.dealID || best.cheapestDealID)}`,
    historicalLowUsd: lookup?.cheapestPriceEver ? Number(lookup.cheapestPriceEver.price) : null,
  };
}

/* ==================== 2. RAWG API (GRÁTIS, CHAVE NO SERVIDOR) ==================== */
interface RawgSearchResponse {
  results?: Array<{
    id: number;
    slug: string;
    name: string;
    rating?: number;
    esrb_rating?: { name: string } | null;
    short_screenshots?: Array<{ id: number; image: string }>;
    platforms?: Array<{
      platform?: { slug?: string; name?: string };
      requirements_en?: { minimum?: string; recommended?: string } | null;
    }>;
  }>;
}

async function fetchRawg(title: string) {
  const apiKey = process.env.RAWG_API_KEY;
  if (!apiKey) return null;

  const q = encodeURIComponent(title);
  const data = await fetchJsonWithTimeout<RawgSearchResponse>(
    `https://api.rawg.io/api/games?key=${encodeURIComponent(apiKey)}&search=${q}&page_size=3`,
  );
  const results = data?.results ?? [];
  if (results.length === 0) return null;

  const lowTarget = title.toLowerCase();
  const match =
    results.find((r) => r.name.toLowerCase() === lowTarget) ||
    results.find((r) => r.name.toLowerCase().includes(lowTarget)) ||
    results[0];

  const pcEntry = (match.platforms ?? []).find((p) => p.platform?.slug === 'pc');
  const screenshots = (match.short_screenshots ?? [])
    .map((s) => s.image)
    .filter((u): u is string => Boolean(u))
    .slice(0, 4);

  return {
    slug: match.slug,
    name: match.name,
    url: `https://rawg.io/games/${match.slug}`,
    rating: typeof match.rating === 'number' && match.rating > 0 ? match.rating : null,
    esrb: match.esrb_rating?.name || null,
    screenshots,
    pcRequirements:
      pcEntry?.requirements_en && (pcEntry.requirements_en.minimum || pcEntry.requirements_en.recommended)
        ? {
            minimum: pcEntry.requirements_en.minimum || null,
            recommended: pcEntry.requirements_en.recommended || null,
          }
        : null,
  };
}

/* ==================== 3. PCGAMINGWIKI CARGO API (GRÁTIS, SEM CHAVE) ==================== */
interface PcgwCargoResponse {
  cargoquery?: Array<{
    title: Record<string, string | undefined>;
  }>;
}

async function fetchPcGamingWiki(title: string) {
  const escaped = title.replace(/"/g, '').replace(/'/g, "''");
  const params = new URLSearchParams({
    action: 'cargoquery',
    format: 'json',
    tables: 'Infobox_game,Input,Video,Cloud',
    join_on:
      'Infobox_game._pageID=Input._pageID,Infobox_game._pageID=Video._pageID,Infobox_game._pageID=Cloud._pageID',
    fields:
      'Infobox_game._pageName=Page,Infobox_game.Available_on=DRM,Input.Controller_support=Controller,Video.Ultra_widescreen=Ultrawide,Video.FPS_60=FPS60,Video.FPS_120=FPS120,Cloud.Steam=SteamCloud',
    where: `Infobox_game._pageName="${escaped}"`,
    limit: '1',
  });

  const data = await fetchJsonWithTimeout<PcgwCargoResponse>(
    `https://www.pcgamingwiki.com/w/api.php?${params.toString()}`,
  );
  const row = data?.cargoquery?.[0]?.title;
  if (!row?.Page) return null;

  const cleanVal = (v?: string) => {
    if (!v) return null;
    const t = v.replace(/&amp;/g, '&').trim();
    if (!t || t.toLowerCase() === 'unknown') return null;
    return t;
  };

  return {
    pageName: row.Page,
    url: `https://www.pcgamingwiki.com/wiki/${encodeURIComponent(row.Page.replace(/ /g, '_'))}`,
    controller: cleanVal(row.Controller),
    ultrawide: cleanVal(row.Ultrawide),
    fps60: cleanVal(row.FPS60),
    fps120: cleanVal(row.FPS120),
    steamCloud: cleanVal(row.SteamCloud),
  };
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'enrich', maxPerMinute: 45 })) return;

  const url = new URL(req.url || '/', 'http://localhost');
  const rawTitle = url.searchParams.get('title') || '';
  const title = cleanGameTitle(rawTitle);

  if (!title || title.length < 2) {
    sendJson(res, 400, { error: 'Informe o título do jogo (?title=...).' }, 60);
    return;
  }

  const [cheapsharkRes, rawgRes, pcgwRes] = await Promise.allSettled([
    fetchCheapShark(title),
    fetchRawg(title),
    fetchPcGamingWiki(title),
  ]);

  sendJson(
    res,
    200,
    {
      title,
      cheapshark: cheapsharkRes.status === 'fulfilled' ? cheapsharkRes.value : null,
      rawg: rawgRes.status === 'fulfilled' ? rawgRes.value : null,
      pcgamingwiki: pcgwRes.status === 'fulfilled' ? pcgwRes.value : null,
    },
    86400,
  );
}
