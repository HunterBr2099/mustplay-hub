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
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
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

/* ==================== 1. STEAM STORE API (SCREENSHOTS OFICIAIS + REQUISITOS EM PT-BR) ==================== */
interface SteamSearchResponse {
  items?: Array<{ id: number; name: string }>;
}

interface SteamAppDetailsResponse {
  [appId: string]: {
    success?: boolean;
    data?: {
      name?: string;
      type?: string;
      screenshots?: Array<{ path_thumbnail?: string; path_full?: string }>;
      pc_requirements?: { minimum?: string; recommended?: string } | unknown[];
    };
  };
}

async function fetchSteamOfficial(title: string, knownAppId?: string | null) {
  let appId = knownAppId && /^\d+$/.test(knownAppId) ? knownAppId : null;

  if (!appId) {
    const search = await fetchJsonWithTimeout<SteamSearchResponse>(
      `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(title)}&l=english&cc=BR`,
    );
    const items = search?.items ?? [];
    const target = normTitle(title);
    const match =
      items.find((i) => normTitle(i.name) === target) ||
      items.find((i) => normTitle(i.name).startsWith(target) && !/\b(soundtrack|artbook|demo|toolkit|sdk|dlc|pack)\b/i.test(i.name));
    if (match) appId = String(match.id);
  }

  if (!appId) return null;

  const details = await fetchJsonWithTimeout<SteamAppDetailsResponse>(
    `https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appId)}&l=brazilian&cc=BR`,
  );
  const entry = details?.[appId];
  if (!entry?.success || !entry.data || entry.data.type !== 'game') return null;

  const screenshots = (entry.data.screenshots ?? [])
    .map((s) => s.path_full || s.path_thumbnail)
    .filter((u): u is string => Boolean(u))
    .slice(0, 4);

  const pcReqsObj =
    entry.data.pc_requirements && !Array.isArray(entry.data.pc_requirements)
      ? entry.data.pc_requirements
      : null;

  const minimum = htmlToPlainLines(pcReqsObj?.minimum);
  const recommended = htmlToPlainLines(pcReqsObj?.recommended);

  if (screenshots.length === 0 && !minimum && !recommended) return null;

  return {
    appId,
    url: `https://store.steampowered.com/app/${appId}/`,
    screenshots,
    pcRequirements: minimum || recommended ? { minimum, recommended } : null,
  };
}

/* ==================== 2. RAWG API (FALLBACK ESTRITO - SEM TOOLKITS/MODS) ==================== */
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

const BAD_RAWG_RE = /\b(toolkit|editor|sdk|modding|mod\b|benchmark|soundtrack|ost|artbook|demo|prototype|test)\b/i;

async function fetchRawg(title: string) {
  const apiKey = process.env.RAWG_API_KEY;
  if (!apiKey) return null;

  const q = encodeURIComponent(title);
  const data = await fetchJsonWithTimeout<RawgSearchResponse>(
    `https://api.rawg.io/api/games?key=${encodeURIComponent(apiKey)}&search=${q}&search_exact=true&ordering=-added&page_size=5`,
  );
  const results = (data?.results ?? []).filter((r) => !BAD_RAWG_RE.test(r.name));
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

/* ==================== 3. PCGAMINGWIKI CARGO API (SPECS PC + UPSCALING DLSS/FSR/XeSS) ==================== */
interface PcgwCargoResponse {
  cargoquery?: Array<{
    title: Record<string, string | undefined>;
  }>;
}

function parseUpscalingTechs(raw: string | null): string[] {
  if (!raw) return [];
  const low = raw.toLowerCase();
  if (low === 'false' || low === 'none' || low === 'n/a' || low === 'unknown') return [];
  const found: string[] = [];
  if (/\bdlss\b/i.test(raw)) {
    const m = raw.match(/DLSS\s*[\d.]+/i);
    found.push(m ? m[0].toUpperCase() : 'NVIDIA DLSS');
  }
  if (/\bfsr\b/i.test(raw)) {
    const m = raw.match(/FSR\s*[\d.]+/i);
    found.push(m ? m[0].toUpperCase() : 'AMD FSR');
  }
  if (/\bxess\b/i.test(raw)) {
    const m = raw.match(/XeSS\s*[\d.]+/i);
    found.push(m ? m[0] : 'Intel XeSS');
  }
  if (/\btsr\b/i.test(raw)) found.push('Unreal TSR');
  if (/\bmetal\s*fx\b/i.test(raw)) found.push('MetalFX');
  if (found.length === 0 && (low === 'true' || low === 'native')) {
    found.push('Suportado (ver PCGamingWiki)');
  }
  return found;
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
      'Infobox_game._pageName=Page,Input.Controller_support=Controller,Video.Ultra_widescreen=Ultrawide,Video.FPS_60=FPS60,Video.FPS_120=FPS120,Video.Upscaling=Upscaling,Video.Upscaling_notes=UpscalingNotes,Video.Ray_tracing=RayTracing,Cloud.Steam=SteamCloud',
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

  const upscalingRaw = cleanVal(row.Upscaling);
  const upscalingNotes = cleanVal(row.UpscalingNotes);
  const upscalingTechs = parseUpscalingTechs(`${upscalingRaw ?? ''} ${upscalingNotes ?? ''}`);

  return {
    pageName: row.Page,
    url: `https://www.pcgamingwiki.com/wiki/${encodeURIComponent(row.Page.replace(/ /g, '_'))}`,
    controller: cleanVal(row.Controller),
    ultrawide: cleanVal(row.Ultrawide),
    fps60: cleanVal(row.FPS60),
    fps120: cleanVal(row.FPS120),
    steamCloud: cleanVal(row.SteamCloud),
    rayTracing: cleanVal(row.RayTracing),
    upscaling: upscalingRaw,
    upscalingTechs,
  };
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'enrich', maxPerMinute: 45 })) return;

  const url = new URL(req.url || '/', 'http://localhost');
  const rawTitle = url.searchParams.get('title') || '';
  const steamAppId = url.searchParams.get('steamAppId') || null;
  const title = cleanGameTitle(rawTitle);

  if (!title || title.length < 2) {
    sendJson(res, 400, { error: 'Informe o título do jogo (?title=...).' }, 60);
    return;
  }

  const [steamRes, rawgRes, pcgwRes] = await Promise.allSettled([
    fetchSteamOfficial(title, steamAppId),
    fetchRawg(title),
    fetchPcGamingWiki(title),
  ]);

  const steam = steamRes.status === 'fulfilled' ? steamRes.value : null;
  const rawg = rawgRes.status === 'fulfilled' ? rawgRes.value : null;
  const pcgamingwiki = pcgwRes.status === 'fulfilled' ? pcgwRes.value : null;

  // Prioriza screenshots e requisitos oficiais da Steam (em PT-BR); usa RAWG estrito apenas como fallback
  const media =
    steam || rawg
      ? {
          source: steam ? 'Steam' : 'RAWG.io',
          url: steam?.url || rawg?.url || '',
          esrb: rawg?.esrb || null,
          screenshots:
            steam && steam.screenshots.length > 0 ? steam.screenshots : (rawg?.screenshots ?? []),
          pcRequirements: steam?.pcRequirements || rawg?.pcRequirements || null,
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
