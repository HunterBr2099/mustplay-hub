import type { IncomingMessage, ServerResponse } from 'node:http';
import { guardApiRequest } from './_security.js';

function sendJson(res: ServerResponse, status: number, body: unknown, cacheSeconds = 900): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', `s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 4}`);
  res.end(JSON.stringify(body));
}

export interface GiveawayItem {
  id: string;
  title: string;
  kind: 'game' | 'dlc' | 'loot';
  status: 'active' | 'upcoming';
  store: string;
  platforms: string;
  worth: string | null;
  thumbnail: string | null;
  description: string;
  instructions: string | null;
  claimUrl: string;
  startDate: string | null;
  endDate: string | null;
  source: 'epic' | 'gamerpower';
}

async function fetchJson<T>(url: string, timeoutMs = 6500): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: ctrl.signal,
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

interface EpicElement {
  id: string;
  title: string;
  description?: string;
  productSlug?: string | null;
  urlSlug?: string | null;
  catalogNs?: { mappings?: Array<{ pageSlug?: string }> };
  keyImages?: Array<{ type: string; url: string }>;
  price?: {
    totalPrice?: {
      discountPrice?: number;
      originalPrice?: number;
      fmtPrice?: { originalPrice?: string };
    };
  };
  promotions?: {
    promotionalOffers?: Array<{
      promotionalOffers?: Array<{
        startDate: string;
        endDate: string;
        discountSetting?: { discountPercentage?: number };
      }>;
    }>;
    upcomingPromotionalOffers?: Array<{
      promotionalOffers?: Array<{
        startDate: string;
        endDate: string;
        discountSetting?: { discountPercentage?: number };
      }>;
    }>;
  } | null;
}

interface EpicResponse {
  data?: {
    Catalog?: {
      searchStore?: {
        elements?: EpicElement[];
      };
    };
  };
}

async function fetchEpicGiveaways(): Promise<GiveawayItem[]> {
  const data = await fetchJson<EpicResponse>(
    'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=pt-BR&country=BR&allowCountries=BR',
  );
  const elements = data?.data?.Catalog?.searchStore?.elements ?? [];
  const results: GiveawayItem[] = [];

  for (const el of elements) {
    const activePromo = el.promotions?.promotionalOffers?.[0]?.promotionalOffers?.find(
      (p) => p.discountSetting?.discountPercentage === 0,
    );
    const upcomingPromo = el.promotions?.upcomingPromotionalOffers?.[0]?.promotionalOffers?.find(
      (p) => p.discountSetting?.discountPercentage === 0,
    );

    const isFreeNow =
      Boolean(activePromo) || el.price?.totalPrice?.discountPrice === 0;
    const promo = activePromo || upcomingPromo;
    if (!isFreeNow && !upcomingPromo) continue;

    const status: 'active' | 'upcoming' = isFreeNow ? 'active' : 'upcoming';
    const img =
      el.keyImages?.find((k) => k.type === 'OfferImageWide')?.url ||
      el.keyImages?.find((k) => k.type === 'DieselStoreFrontWide')?.url ||
      el.keyImages?.find((k) => k.type === 'Thumbnail')?.url ||
      el.keyImages?.[0]?.url ||
      null;

    const slug =
      el.catalogNs?.mappings?.[0]?.pageSlug ||
      el.productSlug?.replace(/\/home$/, '') ||
      el.urlSlug ||
      '';
    const claimUrl = slug
      ? `https://store.epicgames.com/pt-BR/p/${slug}`
      : 'https://store.epicgames.com/pt-BR/free-games';

    const origFmt = el.price?.totalPrice?.fmtPrice?.originalPrice;
    const worth = origFmt && origFmt !== '0' && !/^r\$\s*0[,.]00$/i.test(origFmt) ? origFmt : null;

    results.push({
      id: `epic-${el.id}`,
      title: el.title,
      kind: /\bdlc\b|pack|bundle|add-on|expansion/i.test(el.title) ? 'dlc' : 'game',
      status,
      store: 'Epic Games',
      platforms: 'PC (Epic Games Store)',
      worth,
      thumbnail: img,
      description: el.description || 'Jogo gratuito por tempo limitado na Epic Games Store.',
      instructions: '1. Acesse a página oficial na Epic Games Store. 2. Clique em "Obter" antes do prazo acabar para manter para sempre na sua conta.',
      claimUrl,
      startDate: promo?.startDate ?? null,
      endDate: promo?.endDate ?? null,
      source: 'epic',
    });
  }

  return results;
}

interface GamerPowerRow {
  id: number;
  title: string;
  worth: string;
  thumbnail: string;
  image: string;
  description: string;
  instructions: string;
  open_giveaway_url: string;
  published_date: string;
  type: string;
  platforms: string;
  end_date: string;
  status: string;
}

function detectStore(title: string, platforms: string): string {
  const hay = `${title} ${platforms}`.toLowerCase();
  if (hay.includes('epic games')) return 'Epic Games';
  if (hay.includes('steam')) return 'Steam';
  if (hay.includes('gog')) return 'GOG';
  if (hay.includes('playstation') || hay.includes('ps4') || hay.includes('ps5')) return 'PlayStation';
  if (hay.includes('xbox')) return 'Xbox';
  if (hay.includes('nintendo') || hay.includes('switch')) return 'Nintendo Switch';
  if (hay.includes('itch.io')) return 'itch.io';
  if (hay.includes('ubisoft')) return 'Ubisoft';
  if (hay.includes('ea ') || hay.includes('origin')) return 'EA';
  if (hay.includes('android') || hay.includes('ios')) return 'Mobile';
  return 'PC / DRM-Free';
}

function detectKind(type: string, title: string): 'game' | 'dlc' | 'loot' {
  const t = `${type} ${title}`.toLowerCase();
  if (type.toLowerCase() === 'dlc' || /\b(dlc|expansion|season pass|pack|skin|bundle|loot|starter|in-game|cosmetic)\b/i.test(t)) {
    if (/\b(dlc|expansion|add-on|chapter)\b/i.test(t)) return 'dlc';
    return 'loot';
  }
  if (type.toLowerCase() === 'early access' || type.toLowerCase() === 'beta') return 'loot';
  return 'game';
}

async function fetchGamerPower(): Promise<GiveawayItem[]> {
  const rows = await fetchJson<GamerPowerRow[]>('https://www.gamerpower.com/api/giveaways?sort-by=popularity');
  if (!Array.isArray(rows)) return [];

  return rows
    .filter((r) => r.status?.toLowerCase() === 'active')
    .map((r) => ({
      id: `gp-${r.id}`,
      title: r.title.replace(/\s*Giveaway$/i, '').trim(),
      kind: detectKind(r.type || '', r.title || ''),
      status: 'active' as const,
      store: detectStore(r.title || '', r.platforms || ''),
      platforms: r.platforms || 'PC',
      worth: r.worth && r.worth !== 'N/A' ? r.worth : null,
      thumbnail: r.image || r.thumbnail || null,
      description: r.description || '',
      instructions: r.instructions || null,
      claimUrl: r.open_giveaway_url,
      startDate: r.published_date || null,
      endDate: r.end_date && r.end_date !== 'N/A' ? r.end_date : null,
      source: 'gamerpower' as const,
    }));
}

function normKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'giveaways', maxPerMinute: 30 })) return;

  const [epicRes, gpRes] = await Promise.allSettled([fetchEpicGiveaways(), fetchGamerPower()]);
  const epicItems = epicRes.status === 'fulfilled' ? epicRes.value : [];
  const gpItems = gpRes.status === 'fulfilled' ? gpRes.value : [];

  // Deduplica jogos da Epic que já apareceram pela API oficial da Epic
  const epicKeys = new Set(epicItems.map((e) => normKey(e.title)));
  const merged: GiveawayItem[] = [...epicItems];
  for (const item of gpItems) {
    const k = normKey(item.title.replace(/\(epic games\)/i, ''));
    if (item.store === 'Epic Games' && epicKeys.has(k)) continue;
    merged.push(item);
  }

  // Ordena: Ativos (Jogos primeiro, depois DLCs, depois Loot), Epic/Steam/GOG primeiro, depois Em breve
  const storeWeight = (s: string) => {
    if (s === 'Epic Games') return 0;
    if (s === 'Steam') return 1;
    if (s === 'GOG') return 2;
    if (s === 'PlayStation' || s === 'Xbox' || s === 'Nintendo Switch') return 3;
    return 4;
  };
  const kindWeight = (k: GiveawayItem['kind']) => (k === 'game' ? 0 : k === 'dlc' ? 1 : 2);

  merged.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    if (kindWeight(a.kind) !== kindWeight(b.kind)) return kindWeight(a.kind) - kindWeight(b.kind);
    return storeWeight(a.store) - storeWeight(b.store);
  });

  sendJson(
    res,
    200,
    {
      ok: true,
      updatedAt: new Date().toISOString(),
      total: merged.length,
      items: merged,
    },
    900,
  );
}
