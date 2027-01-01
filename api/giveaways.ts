import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { guardApiRequest } from './_security.js';

function sendJson(res: ServerResponse, status: number, body: unknown, cacheSeconds = 900): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', `s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 4}`);
  res.setHeader('Vary', 'x-vercel-ip-country');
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
  worthUsd: number | null;
  isFeaturedQuality: boolean;
  thumbnail: string | null;
  description: string;
  instructions: string | null;
  claimUrl: string;
  startDate: string | null;
  endDate: string | null;
  source: 'epic' | 'luna' | 'gamerpower' | 'cheapshark';
}

const REGION_META: Record<string, { label: string; locale: string }> = {
  BR: { label: 'Brasil (BR)', locale: 'pt-BR' },
  PT: { label: 'Portugal (PT)', locale: 'pt-BR' },
  US: { label: 'Estados Unidos (US)', locale: 'en-US' },
  GB: { label: 'Reino Unido (GB)', locale: 'en-US' },
  CA: { label: 'Canadá (CA)', locale: 'en-US' },
  ES: { label: 'Espanha (ES)', locale: 'es-ES' },
  MX: { label: 'México (MX)', locale: 'es-MX' },
  AR: { label: 'Argentina (AR)', locale: 'es-MX' },
  DE: { label: 'Alemanha (DE)', locale: 'de' },
  FR: { label: 'França (FR)', locale: 'fr' },
  JP: { label: 'Japão (JP)', locale: 'ja' },
  RU: { label: 'Rússia (RU)', locale: 'ru' },
};

function resolveRegion(req: IncomingMessage, rawParam: string | null): { country: string; label: string; locale: string } {
  const param = (rawParam || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(param)) {
    const meta = REGION_META[param] || { label: param, locale: 'en-US' };
    return { country: param, ...meta };
  }
  const vercelCountry = String(req.headers['x-vercel-ip-country'] || '').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(vercelCountry)) {
    const meta = REGION_META[vercelCountry] || { label: vercelCountry, locale: 'en-US' };
    return { country: vercelCountry, ...meta };
  }
  return { country: 'BR', ...REGION_META.BR };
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

function parseWorthUsd(worth: string | null | undefined): number | null {
  if (!worth || worth === 'N/A') return null;
  const m = worth.replace(',', '.').match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

function isRegionBlockedForCountry(text: string, country: string): boolean {
  const low = text.toLowerCase();
  if (country !== 'US' && /\b(us only|usa only|united states only|north america only)\b/.test(low)) return true;
  if (!['GB', 'DE', 'FR', 'ES', 'PT', 'IT', 'NL', 'PL'].includes(country) && /\b(eu only|europe only|uk only)\b/.test(low)) return true;
  if (country !== 'JP' && /\b(japan only|jp only)\b/.test(low)) return true;
  if (country === 'BR' && /\b(not available in brazil|unavailable in brazil|excl\.\s*brazil)\b/.test(low)) return true;
  return false;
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
  data?: { Catalog?: { searchStore?: { elements?: EpicElement[] } } };
}

async function fetchEpicGiveaways(country: string, locale: string): Promise<GiveawayItem[]> {
  const data = await fetchJson<EpicResponse>(
    `https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=${encodeURIComponent(locale)}&country=${encodeURIComponent(country)}&allowCountries=${encodeURIComponent(country)}`,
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

    const isFreeNow = Boolean(activePromo) || el.price?.totalPrice?.discountPrice === 0;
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
      ? `https://store.epicgames.com/${locale}/p/${slug}`
      : `https://store.epicgames.com/${locale}/free-games`;

    const origFmt = el.price?.totalPrice?.fmtPrice?.originalPrice;
    const worth = origFmt && origFmt !== '0' && !/^(r\$|\$|€)\s*0[,.]00$/i.test(origFmt) ? origFmt : null;

    results.push({
      id: `epic-${el.id}`,
      title: el.title,
      kind: /\bdlc\b|pack|bundle|add-on|expansion/i.test(el.title) ? 'dlc' : 'game',
      status,
      store: 'Epic Games',
      platforms: `PC (Epic Games · ${country})`,
      worth,
      worthUsd: parseWorthUsd(worth),
      isFeaturedQuality: true,
      thumbnail: img,
      description: el.description || 'Jogo oficial gratuito por tempo limitado na Epic Games Store.',
      instructions: '1. Abra a página oficial na Epic Games Store. 2. Clique em "Obter" antes do prazo acabar para manter para sempre na sua conta.',
      claimUrl,
      startDate: promo?.startDate ?? null,
      endDate: promo?.endDate ?? null,
      source: 'epic',
    });
  }

  return results;
}

interface LunaClaimRaw {
  id: string;
  title: string;
  redeemOn: string;
  worth: string;
  endDate: string;
  description: string;
  thumbnail: string | null;
  claimUrl: string;
}

function loadAmazonLunaClaims(): GiveawayItem[] {
  try {
    const filePath = path.join(process.cwd(), 'public', 'data', 'luna-claims.json');
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as { items?: LunaClaimRaw[] };
    const now = Date.now();
    return (parsed.items ?? [])
      .filter((item) => {
        const endMs = Date.parse(`${item.endDate}T23:59:59Z`);
        return Number.isNaN(endMs) || endMs > now;
      })
      .map((item) => ({
        id: item.id,
        title: item.title,
        kind: 'game' as const,
        status: 'active' as const,
        store: 'Amazon Luna (Prime)',
        platforms: `PC (Resgate via ${item.redeemOn})`,
        worth: item.worth,
        worthUsd: 20,
        isFeaturedQuality: true,
        thumbnail: item.thumbnail,
        description: item.description,
        instructions: `1. Acesse luna.amazon.com/claims com sua conta Amazon Prime. 2. Clique em "Resgatar jogo" para ativar permanentemente na sua conta ${item.redeemOn}.`,
        claimUrl: item.claimUrl,
        startDate: null,
        endDate: item.endDate,
        source: 'luna' as const,
      }));
  } catch {
    return [];
  }
}

interface CheapSharkDeal {
  title: string;
  dealID: string;
  storeID: string;
  salePrice: string;
  normalPrice: string;
  savings: string;
  thumb: string;
}

const CS_STORE_MAP: Record<string, string> = {
  '1': 'Steam',
  '7': 'GOG',
  '11': 'Humble Store',
  '25': 'Epic Games',
};

async function fetchCheapSharkFreebies(): Promise<GiveawayItem[]> {
  const rows = await fetchJson<CheapSharkDeal[]>(
    'https://www.cheapshark.com/api/1.0/deals?storeID=1,7,11,25&upperPrice=0&pageSize=20',
  );
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => Number(r.salePrice) === 0 && Number(r.normalPrice) >= 5)
    .map((r) => ({
      id: `cs-${r.dealID}`,
      title: r.title,
      kind: 'game' as const,
      status: 'active' as const,
      store: CS_STORE_MAP[r.storeID] || 'PC',
      platforms: `PC (${CS_STORE_MAP[r.storeID] || 'PC'})`,
      worth: `$${Number(r.normalPrice).toFixed(2)}`,
      worthUsd: Number(r.normalPrice),
      isFeaturedQuality: true,
      thumbnail: r.thumb || null,
      description: `Jogo pago com 100% de desconto temporário em ${CS_STORE_MAP[r.storeID] || 'PC'}.`,
      instructions: 'Clique em "Resgatar grátis" para abrir a oferta 100% gratuita na loja oficial.',
      claimUrl: `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(r.dealID)}`,
      startDate: null,
      endDate: null,
      source: 'cheapshark' as const,
    }));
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

const MAJOR_STORES = new Set([
  'Epic Games',
  'Steam',
  'GOG',
  'Amazon Luna (Prime)',
  'PlayStation',
  'Xbox',
  'Nintendo Switch',
  'Ubisoft',
  'EA',
]);

function detectStore(title: string, platforms: string): string {
  const hay = `${title} ${platforms}`.toLowerCase();
  if (hay.includes('prime gaming') || hay.includes('amazon luna') || hay.includes('amazon games')) return 'Amazon Luna (Prime)';
  if (hay.includes('epic games')) return 'Epic Games';
  if (hay.includes('steam')) return 'Steam';
  if (hay.includes('gog')) return 'GOG';
  if (hay.includes('playstation') || hay.includes('ps4') || hay.includes('ps5')) return 'PlayStation';
  if (hay.includes('xbox')) return 'Xbox';
  if (hay.includes('nintendo') || hay.includes('switch')) return 'Nintendo Switch';
  if (hay.includes('ubisoft')) return 'Ubisoft';
  if (hay.includes('ea ') || hay.includes('origin')) return 'EA';
  if (hay.includes('indiegala')) return 'IndieGala';
  if (hay.includes('itch.io')) return 'itch.io';
  if (hay.includes('android') || hay.includes('ios')) return 'Mobile';
  return 'PC / DRM-Free';
}

function detectKind(type: string, title: string): 'game' | 'dlc' | 'loot' {
  const t = `${type} ${title}`.toLowerCase();
  if (type.toLowerCase() === 'dlc' || /\b(dlc|expansion|season pass|pack|skin|bundle|loot|starter|in-game|cosmetic)\b/i.test(t)) {
    if (/\b(dlc|expansion|add-on|chapter)\b/i.test(t) && !/\b(starter|skin|cosmetic|currency|gold|pack|loot|bundle)\b/i.test(t)) {
      return 'dlc';
    }
    return 'loot';
  }
  if (type.toLowerCase() === 'early access' || type.toLowerCase() === 'beta') return 'loot';
  return 'game';
}

async function fetchGamerPower(country: string): Promise<GiveawayItem[]> {
  const rows = await fetchJson<GamerPowerRow[]>('https://www.gamerpower.com/api/giveaways?sort-by=popularity');
  if (!Array.isArray(rows)) return [];

  return rows
    .filter((r) => r.status?.toLowerCase() === 'active')
    .filter((r) => !isRegionBlockedForCountry(`${r.title} ${r.description} ${r.instructions}`, country))
    .map((r) => {
      const store = detectStore(r.title || '', r.platforms || '');
      const kind = detectKind(r.type || '', r.title || '');
      const worthUsd = parseWorthUsd(r.worth);
      const isMajorStore = MAJOR_STORES.has(store);
      const isRealGame =
        kind === 'game'
          ? isMajorStore && (worthUsd === null || worthUsd >= 9.99)
          : kind === 'dlc'
            ? isMajorStore
            : false;

      return {
        id: `gp-${r.id}`,
        title: r.title.replace(/\s*Giveaway$/i, '').trim(),
        kind,
        status: 'active' as const,
        store,
        platforms: r.platforms || 'PC',
        worth: r.worth && r.worth !== 'N/A' ? r.worth : null,
        worthUsd,
        isFeaturedQuality: isRealGame,
        thumbnail: r.image || r.thumbnail || null,
        description: r.description || '',
        instructions: r.instructions || null,
        claimUrl: r.open_giveaway_url,
        startDate: r.published_date || null,
        endDate: r.end_date && r.end_date !== 'N/A' ? r.end_date : null,
        source: 'gamerpower' as const,
      };
    });
}

function normKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'giveaways', maxPerMinute: 30 })) return;

  const url = new URL(req.url || '/', 'http://localhost');
  const region = resolveRegion(req, url.searchParams.get('country'));

  const [epicRes, csRes, gpRes] = await Promise.allSettled([
    fetchEpicGiveaways(region.country, region.locale),
    fetchCheapSharkFreebies(),
    fetchGamerPower(region.country),
  ]);

  const epicItems = epicRes.status === 'fulfilled' ? epicRes.value : [];
  const lunaItems = loadAmazonLunaClaims();
  const csItems = csRes.status === 'fulfilled' ? csRes.value : [];
  const gpItems = gpRes.status === 'fulfilled' ? gpRes.value : [];

  const seenKeys = new Set<string>();
  const merged: GiveawayItem[] = [];

  for (const list of [epicItems, lunaItems, csItems, gpItems]) {
    for (const item of list) {
      const k = `${normKey(item.title)}::${item.store}`;
      const titleOnly = normKey(item.title);
      if (seenKeys.has(k) || (item.source !== 'epic' && item.source !== 'luna' && seenKeys.has(titleOnly))) {
        continue;
      }
      seenKeys.add(k);
      seenKeys.add(titleOnly);
      merged.push(item);
    }
  }

  const storeWeight = (s: string) => {
    if (s === 'Epic Games') return 0;
    if (s === 'Amazon Luna (Prime)') return 1;
    if (s === 'Steam') return 2;
    if (s === 'GOG') return 3;
    if (s === 'PlayStation' || s === 'Xbox' || s === 'Nintendo Switch') return 4;
    if (s === 'Ubisoft' || s === 'EA') return 5;
    return 6;
  };
  const kindWeight = (k: GiveawayItem['kind']) => (k === 'game' ? 0 : k === 'dlc' ? 1 : 2);

  merged.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    if (a.isFeaturedQuality !== b.isFeaturedQuality) return a.isFeaturedQuality ? -1 : 1;
    if (kindWeight(a.kind) !== kindWeight(b.kind)) return kindWeight(a.kind) - kindWeight(b.kind);
    return storeWeight(a.store) - storeWeight(b.store);
  });

  sendJson(
    res,
    200,
    {
      ok: true,
      region,
      updatedAt: new Date().toISOString(),
      total: merged.length,
      items: merged,
    },
    900,
  );
}
