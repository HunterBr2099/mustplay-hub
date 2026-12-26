import type { IncomingMessage, ServerResponse } from 'node:http';
import { guardApiRequest } from '../_security.js';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
  res.end(JSON.stringify(body));
}

function extractRecompUsername(raw: string): string | null {
  const cleaned = raw.trim().replace(/\/+$/, '');
  if (!cleaned) return null;
  const urlMatch = cleaned.match(/(?:recompachievements|recomplauncher)\.(?:org|com)\/(?:account|user|u|profile)\/([^/?#]+)/i);
  const candidate = urlMatch ? urlMatch[1] : cleaned.replace(/^@/, '');
  return /^[a-zA-Z0-9_.-]{2,50}$/.test(candidate) ? candidate : null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x2F;/g, '/');
}

function parseProfileHtml(html: string): Array<{ name: string; rawName: string; status: string }> {
  const results: Array<{ name: string; rawName: string; status: string }> = [];
  const seen = new Set<string>();

  // Cada card de jogo concluído/masterizado na página /account/<user>
  const itemRegex = /<li[^>]*href="\/games\/[^"]+"[^>]*>[\s\S]*?<\/li>|<li class="flex min-w-0 items-center gap-3[^>]*>[\s\S]*?<\/li>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemRegex.exec(html)) !== null) {
    const block = match[0];
    if (!block.includes('/games/')) continue;

    const statusMatch = block.match(/>\s*(Mastered|Beaten|Completed)\s*</i);
    if (!statusMatch) continue;
    const status = statusMatch[1];

    // Extrai o texto do link /games/<slug>
    const linkMatch = block.match(/href="\/games\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i);
    const rawText = linkMatch
      ? decodeHtmlEntities(linkMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
      : '';

    if (!rawText) continue;

    // Remove prefixo técnico de recomp (ex.: "bbport: Bloodborne" -> "Bloodborne", "Super3D: Super Mario 3D World" -> "Super Mario 3D World")
    const stripped = rawText.includes(': ') ? rawText.split(': ').slice(1).join(': ').trim() : rawText;
    const cleanName = stripped.length >= 3 ? stripped : rawText;
    const key = cleanName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({ name: cleanName, rawName: rawText, status });
  }

  return results;
}

/**
 * Lê o perfil público do RecompAchievements (RecompLauncher) em https://recompachievements.org/account/<user>
 * e retorna os jogos com selo Beaten ou Mastered sem precisar de chave de API.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!guardApiRequest(req, res, { bucket: 'recomp', maxPerMinute: 20 })) return;
  const url = new URL(req.url || '/', 'http://localhost');
  const rawInput = url.searchParams.get('user') || url.searchParams.get('profile') || '';
  const user = extractRecompUsername(rawInput);

  if (!user) {
    sendJson(res, 400, {
      error: 'Informe o link do seu perfil no RecompAchievements (ex.: https://recompachievements.org/account/seu_usuario) ou o nome de usuário.',
    });
    return;
  }

  try {
    const profileUrl = `https://recompachievements.org/account/${encodeURIComponent(user)}`;
    const resp = await fetch(profileUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
    });

    if (resp.status === 404) {
      sendJson(res, 404, { error: `Perfil "${user}" não encontrado em recompachievements.org.` });
      return;
    }
    if (!resp.ok) {
      sendJson(res, resp.status, { error: `Não foi possível ler o perfil no RecompAchievements (HTTP ${resp.status}).` });
      return;
    }

    const html = await resp.text();
    const games = parseProfileHtml(html);

    sendJson(res, 200, {
      source: 'recompachievements',
      user,
      profile: { username: user, name: user },
      total: games.length,
      titles: games.map((g) => g.name),
      games,
    });
  } catch {
    sendJson(res, 502, { error: 'Erro ao consultar o perfil no RecompAchievements. Tente novamente em instantes.' });
  }
}
