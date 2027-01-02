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

function normTitle(s: string): string {
  return s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function htmlToPlainLines(html: string | undefined): string | null {
  if (!html) return null;
  const text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length >= 15 ? text : null;
}

/* ==================== BASE CURADA DE UPSCALING (DLSS / FSR / XeSS / TSR) & RAY TRACING ==================== */
interface CuratedPcTech {
  upscalingTechs: string[];
  rayTracing?: string;
  ultrawide?: string;
  fps120?: string;
}

const CURATED_PC_TECH: Record<string, CuratedPcTech> = {
  'cyberpunk 2077': { upscalingTechs: ['NVIDIA DLSS 3.5 (Frame Gen)', 'AMD FSR 3', 'Intel XeSS'], rayTracing: 'Sim (Path Tracing)', ultrawide: 'Sim', fps120: 'Sim' },
  'alan wake 2': { upscalingTechs: ['NVIDIA DLSS 3.5 (Frame Gen)', 'AMD FSR 2'], rayTracing: 'Sim (Path Tracing)', ultrawide: 'Sim', fps120: 'Sim' },
  'baldurs gate 3': { upscalingTechs: ['NVIDIA DLSS 2', 'AMD FSR 2.2'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'elden ring': { upscalingTechs: [], rayTracing: 'Sim', ultrawide: 'Não (60 FPS travado)', fps120: 'Não (60 FPS)' },
  'the witcher 3 wild hunt': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 2.1', 'Intel XeSS'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'red dead redemption 2': { upscalingTechs: ['NVIDIA DLSS 2', 'AMD FSR 2'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'god of war': { upscalingTechs: ['NVIDIA DLSS 2', 'AMD FSR 2'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'god of war ragnarok': { upscalingTechs: ['NVIDIA DLSS 3.7 (Frame Gen)', 'AMD FSR 3.1', 'Intel XeSS'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'ghost of tsushima': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 3', 'Intel XeSS'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'the last of us part i': { upscalingTechs: ['NVIDIA DLSS 3', 'AMD FSR 3'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'the last of us part ii remastered': { upscalingTechs: ['NVIDIA DLSS 3', 'AMD FSR 3.1', 'Intel XeSS'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'marvels spider man remastered': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 2.1', 'Intel XeSS'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'marvels spider man 2': { upscalingTechs: ['NVIDIA DLSS 3.5 (Frame Gen)', 'AMD FSR 3.1', 'Intel XeSS'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'horizon forbidden west': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 2.2', 'Intel XeSS'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'ratchet clank rift apart': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 2.1', 'Intel XeSS'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'returnal': { upscalingTechs: ['NVIDIA DLSS 2', 'AMD FSR 2'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'uncharted legacy of thieves collection': { upscalingTechs: ['NVIDIA DLSS 2', 'AMD FSR 2'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'resident evil 4': { upscalingTechs: ['AMD FSR 2'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'resident evil village': { upscalingTechs: ['AMD FSR 1'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'resident evil 2': { upscalingTechs: ['AMD FSR 1'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'silent hill 2': { upscalingTechs: ['NVIDIA DLSS 3', 'AMD FSR 3', 'Intel XeSS', 'Unreal TSR'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'black myth wukong': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 3', 'Intel XeSS', 'Unreal TSR'], rayTracing: 'Sim (Path Tracing)', ultrawide: 'Sim', fps120: 'Sim' },
  'clair obscur expedition 33': { upscalingTechs: ['NVIDIA DLSS', 'AMD FSR', 'Intel XeSS', 'Unreal TSR'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'monster hunter wilds': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 3 (Frame Gen)'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'kingdom come deliverance ii': { upscalingTechs: ['NVIDIA DLSS', 'AMD FSR'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'final fantasy vii rebirth': { upscalingTechs: ['NVIDIA DLSS'], rayTracing: 'Não', ultrawide: 'Parcial', fps120: 'Sim' },
  'final fantasy xvi': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 3', 'Intel XeSS'], rayTracing: 'Não', ultrawide: 'Parcial', fps120: 'Sim' },
  'control': { upscalingTechs: ['NVIDIA DLSS 2'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'doom eternal': { upscalingTechs: ['NVIDIA DLSS 2'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'doom the dark ages': { upscalingTechs: ['NVIDIA DLSS 4 (Frame Gen)', 'AMD FSR 3', 'Intel XeSS'], rayTracing: 'Sim (Obrigatório)', ultrawide: 'Sim', fps120: 'Sim' },
  'metro exodus': { upscalingTechs: ['NVIDIA DLSS 2'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'death stranding': { upscalingTechs: ['NVIDIA DLSS 2', 'AMD FSR 2', 'Intel XeSS'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'forza horizon 5': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 2.2', 'Intel XeSS'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'hogwarts legacy': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 2', 'Intel XeSS'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'starfield': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 3', 'Intel XeSS'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
  'dead space': { upscalingTechs: ['NVIDIA DLSS 2', 'AMD FSR 2'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'a plague tale requiem': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'hitman world of assassination': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 2', 'Intel XeSS'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'dragons dogma 2': { upscalingTechs: ['NVIDIA DLSS 3 (Frame Gen)', 'AMD FSR 3'], rayTracing: 'Sim', ultrawide: 'Sim', fps120: 'Sim' },
  'grand theft auto v': { upscalingTechs: ['NVIDIA DLSS 3', 'AMD FSR 3'], rayTracing: 'Sim (Enhanced)', ultrawide: 'Sim', fps120: 'Sim' },
  'indiana jones and the great circle': { upscalingTechs: ['NVIDIA DLSS 3.5 (Frame Gen)', 'AMD FSR 3'], rayTracing: 'Sim (Path Tracing)', ultrawide: 'Sim', fps120: 'Sim' },
  'split fiction': { upscalingTechs: ['NVIDIA DLSS', 'AMD FSR', 'Intel XeSS'], rayTracing: 'Não', ultrawide: 'Sim', fps120: 'Sim' },
};

function detectUpscalingFromText(text: string): string[] {
  const found: string[] = [];
  if (/\bdlss\b/i.test(text)) found.push('NVIDIA DLSS');
  if (/\bfsr\b/i.test(text)) found.push('AMD FSR');
  if (/\bxess\b/i.test(text)) found.push('Intel XeSS');
  if (/\bmetal\s*fx\b/i.test(text)) found.push('MetalFX');
  return found;
}

/* ==================== 1. STEAM STORE API (SCREENSHOTS + REQUISITOS PT-BR + SPECS PC) ==================== */
interface SteamSearchResponse {
  items?: Array<{ id: number; name: string }>;
}

interface SteamAppDetailsResponse {
  [appId: string]: {
    success?: boolean;
    data?: {
      name?: string;
      type?: string;
      release_date?: { date?: string };
      controller_support?: string;
      about_the_game?: string;
      categories?: Array<{ id: number; description: string }>;
      screenshots?: Array<{ path_thumbnail?: string; path_full?: string }>;
      pc_requirements?: { minimum?: string; recommended?: string } | unknown[];
    };
  };
}

async function fetchSteamOfficial(title: string, knownAppId?: string | null, expectedYear?: number | null) {
  let appId = knownAppId && /^\d+$/.test(knownAppId) ? knownAppId : null;

  if (!appId) {
    const search = await fetchJsonWithTimeout<SteamSearchResponse>(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(title)}&l=english&cc=BR`,
    );
    const items = search?.items ?? [];
    const target = normTitle(title);
    const match =
      items.find((i) => normTitle(i.name) === target) ||
      items.find(
        (i) =>
          normTitle(i.name).startsWith(target) &&
          !/\b(soundtrack|artbook|demo|toolkit|sdk|dlc|pack)\b/i.test(i.name),
      );
    if (match) appId = String(match.id);
  }

  if (!appId) return null;

  const details = await fetchJsonWithTimeout<SteamAppDetailsResponse>(
    `https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appId)}&l=brazilian&cc=BR`,
  );
  const entry = details?.[appId];
  if (!entry?.success || !entry.data || entry.data.type !== 'game') return null;

  // Se o appId não veio explícito e temos o ano esperado da edição, evita confundir clássico (ex.: RE4 2005) com remake (2023)
  if (!knownAppId && expectedYear && entry.data.release_date?.date) {
    const ym = entry.data.release_date.date.match(/\b(19\d{2}|20\d{2})\b/);
    if (ym && Math.abs(Number(ym[1]) - expectedYear) > 4) {
      return null;
    }
  }

  const d = entry.data;
  const screenshots = (d.screenshots ?? [])
    .map((s) => s.path_full || s.path_thumbnail)
    .filter((u): u is string => Boolean(u))
    .slice(0, 4);

  const pcReqsObj =
    d.pc_requirements && !Array.isArray(d.pc_requirements) ? d.pc_requirements : null;

  const minimum = htmlToPlainLines(pcReqsObj?.minimum);
  const recommended = htmlToPlainLines(pcReqsObj?.recommended);

  const catIds = new Set((d.categories ?? []).map((c) => c.id));
  const controller =
    d.controller_support === 'full' || catIds.has(28)
      ? 'Full'
      : catIds.has(18)
        ? 'Partial'
        : null;
  const steamCloud = catIds.has(23) ? 'true' : null;
  const hdr = catIds.has(61) ? 'true' : null;

  const textBlob = `${d.about_the_game ?? ''} ${minimum ?? ''} ${recommended ?? ''}`;
  const textUpscaling = detectUpscalingFromText(textBlob);
  const textRt = /\bray\s*tracing\b|\bpath\s*tracing\b/i.test(textBlob) ? 'Sim' : null;

  return {
    appId,
    url: `https://store.steampowered.com/app/${appId}/`,
    screenshots,
    pcRequirements: minimum || recommended ? { minimum, recommended } : null,
    controller,
    steamCloud,
    hdr,
    textUpscaling,
    textRt,
  };
}

/* ==================== 2. RAWG API (FALLBACK ESTRITO - SEM TOOLKITS/MODS) ==================== */
interface RawgSearchResponse {
  results?: Array<{
    id: number;
    slug: string;
    name: string;
    released?: string | null;
    rating?: number;
    esrb_rating?: { name: string } | null;
    short_screenshots?: Array<{ id: number; image: string }>;
    platforms?: Array<{
      platform?: { slug?: string; name?: string };
      requirements_en?: { minimum?: string; recommended?: string } | null;
    }>;
  }>;
}

const BAD_RAWG_RE = /\b(toolkit|editor|sdk|modding|mod\b|benchmark|soundtrack|ost|artbook|demo|prototype|test)\b/i;

async function fetchRawg(title: string, expectedYear?: number | null) {
  const apiKey = process.env.RAWG_API_KEY;
  if (!apiKey) return null;

  const q = encodeURIComponent(title);
  const data = await fetchJsonWithTimeout<RawgSearchResponse>(
    `https://api.rawg.io/api/games?key=${encodeURIComponent(apiKey)}&search=${q}&search_exact=true&ordering=-added&page_size=6`,
  );
  const results = (data?.results ?? []).filter((r) => {
    if (BAD_RAWG_RE.test(r.name)) return false;
    if (expectedYear && r.released) {
      const ry = Number(r.released.slice(0, 4));
      if (!Number.isNaN(ry) && Math.abs(ry - expectedYear) > 2) return false;
    }
    return true;
  });
  if (results.length === 0) return null;

  const target = normTitle(title);
  const match =
    results.find((r) => normTitle(r.name) === target) ||
    results.find((r) => normTitle(r.name).startsWith(target));
  if (!match) return null;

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

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'enrich', maxPerMinute: 45 })) return;

  const url = new URL(req.url || '/', 'http://localhost');
  const rawTitle = url.searchParams.get('title') || '';
  const rawYear = url.searchParams.get('year');
  const expectedYear = rawYear && /^\d{4}$/.test(rawYear) ? Number(rawYear) : null;
  const isPc = url.searchParams.get('isPc') !== '0';
  const steamAppId = url.searchParams.get('steamAppId') || null;
  const title = cleanGameTitle(rawTitle);

  if (!title || title.length < 2) {
    sendJson(res, 400, { error: 'Informe o título do jogo (?title=...).' }, 60);
    return;
  }

  const [steamRes, rawgRes] = await Promise.allSettled([
    isPc ? fetchSteamOfficial(title, steamAppId, expectedYear) : Promise.resolve(null),
    fetchRawg(title, expectedYear),
  ]);

  const steam = steamRes.status === 'fulfilled' ? steamRes.value : null;
  const rawg = rawgRes.status === 'fulfilled' ? rawgRes.value : null;

  // Para jogos clássicos (ex.: RE4 2005), não aplica upscaling de remake moderno (2023)
  const rawCuratedTech = isPc ? (CURATED_PC_TECH[normTitle(title)] ?? null) : null;
  const curatedTech =
    rawCuratedTech && expectedYear && expectedYear < 2016 && rawCuratedTech.upscalingTechs.length > 0 && !/witcher 3|grand theft auto/i.test(title)
      ? null
      : rawCuratedTech;
  const upscalingTechs =
    curatedTech && curatedTech.upscalingTechs.length > 0
      ? curatedTech.upscalingTechs
      : isPc
        ? (steam?.textUpscaling ?? [])
        : [];
  const rayTracing = curatedTech?.rayTracing ?? (isPc ? steam?.textRt : null) ?? null;

  const hasPcSpecs =
    isPc &&
    Boolean(
      curatedTech || steam?.controller || steam?.steamCloud || steam?.hdr || upscalingTechs.length > 0 || rayTracing,
    );

  const pcgamingwiki = hasPcSpecs
    ? {
        pageName: title,
        url: `https://www.pcgamingwiki.com/w/index.php?search=${encodeURIComponent(title)}`,
        controller: steam?.controller ?? null,
        ultrawide: curatedTech?.ultrawide ?? null,
        fps60: curatedTech ? 'Sim' : null,
        fps120: curatedTech?.fps120 ?? null,
        steamCloud: steam?.steamCloud ?? null,
        rayTracing,
        upscaling: upscalingTechs.length > 0 ? upscalingTechs.join(', ') : curatedTech ? 'Não suportado' : null,
        upscalingTechs,
      }
    : null;

  const media =
    steam || rawg
      ? {
          source: steam ? 'Steam' : 'RAWG.io',
          url: steam?.url || rawg?.url || '',
          esrb: rawg?.esrb || null,
          screenshots:
            steam && steam.screenshots.length > 0 ? steam.screenshots : (rawg?.screenshots ?? []),
          pcRequirements: isPc ? (steam?.pcRequirements || rawg?.pcRequirements || null) : null,
        }
      : null;

  sendJson(
    res,
    200,
    {
      title,
      media,
      pcgamingwiki,
    },
    86400,
  );
}
