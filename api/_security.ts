import type { IncomingMessage, ServerResponse } from 'node:http';

const ALLOWED_HOST_PATTERNS = [
  /^mustplay-hub\.vercel\.app$/i,
  /^mustplay-hub-[a-z0-9-]+\.vercel\.app$/i,
  /^localhost(?::\d+)?$/i,
  /^127\.0\.0\.1(?::\d+)?$/i,
];

interface RateEntry {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateEntry>();

function isAllowedOriginHeader(value: string | undefined): boolean {
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return ALLOWED_HOST_PATTERNS.some((pattern) => pattern.test(parsed.host));
  } catch {
    return false;
  }
}

function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export interface GuardOptions {
  bucket: string;
  maxPerMinute: number;
  requireOrigin?: boolean;
}

/**
 * Protege rotas /api/* contra uso abusivo de terceiros (Origin/Referer check)
 * e excesso de requisições por IP em janela deslizante de 1 minuto.
 * Retorna true se a requisição puder continuar; false se já respondeu com 403/429.
 */
export function guardApiRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: GuardOptions,
): boolean {
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  const referer = typeof req.headers.referer === 'string' ? req.headers.referer : undefined;

  if (options.requireOrigin && !origin && !referer) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Origem da requisição não autorizada.' }));
    return false;
  }

  if (!isAllowedOriginHeader(origin) || !isAllowedOriginHeader(referer)) {
    res.statusCode = 403;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Origem não permitida para esta API.' }));
    return false;
  }

  const now = Date.now();
  const key = `${options.bucket}:${getClientIp(req)}`;
  const existing = rateBuckets.get(key);

  if (!existing || now > existing.resetAt) {
    // Limpeza simples para evitar crescimento indefinido em memória
    if (rateBuckets.size > 2000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }

  if (existing.count >= options.maxPerMinute) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    res.statusCode = 429;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Retry-After', String(retryAfterSec));
    res.end(
      JSON.stringify({
        error: `Muitas requisições seguidas. Aguarde ${retryAfterSec}s e tente novamente.`,
      }),
    );
    return false;
  }

  existing.count += 1;
  return true;
}
