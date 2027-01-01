import type { Language } from './i18n';

export type AppRoute =
  | { kind: 'ranking' }
  | { kind: 'releases' }
  | { kind: 'timelines'; franchiseId?: string }
  | { kind: 'coop' }
  | { kind: 'awards' }
  | { kind: 'free' }
  | { kind: 'game'; gameId: string }
  | { kind: 'not-found'; path: string };

/**
 * Converte pathname em rota estruturada do app sem depender de bibliotecas externas.
 */
export function parseRoute(pathname: string): AppRoute {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/' || normalized === '/ranking' || normalized === '/index.html') {
    return { kind: 'ranking' };
  }
  if (normalized === '/releases') {
    return { kind: 'releases' };
  }
  if (normalized === '/timelines') {
    return { kind: 'timelines' };
  }
  if (normalized === '/coop') {
    return { kind: 'coop' };
  }
  if (normalized === '/premiacoes' || normalized === '/awards') {
    return { kind: 'awards' };
  }
  if (normalized === '/gratis' || normalized === '/free') {
    return { kind: 'free' };
  }
  const timelineMatch = normalized.match(/^\/timelines\/([^/]+)$/);
  if (timelineMatch) {
    return { kind: 'timelines', franchiseId: decodeURIComponent(timelineMatch[1]) };
  }
  const gameMatch = normalized.match(/^\/game\/([^/]+)$/);
  if (gameMatch) {
    return { kind: 'game', gameId: decodeURIComponent(gameMatch[1]) };
  }
  return { kind: 'not-found', path: pathname };
}

export function buildRouteUrl(route: AppRoute, lang: Language, preserveHash?: string): string {
  let path = '/';
  if (route.kind === 'releases') path = '/releases';
  else if (route.kind === 'coop') path = '/coop';
  else if (route.kind === 'awards') path = '/premiacoes';
  else if (route.kind === 'free') path = '/gratis';
  else if (route.kind === 'timelines') {
    path = route.franchiseId ? `/timelines/${encodeURIComponent(route.franchiseId)}` : '/timelines';
  } else if (route.kind === 'game') {
    path = `/game/${encodeURIComponent(route.gameId)}`;
  }

  const params = new URLSearchParams();
  if (lang !== 'pt-BR') {
    params.set('lang', lang);
  }
  const search = params.toString();
  // Preserva hash de sincronização (#sync=...) até ser lido pelo App
  const safeHash = preserveHash && preserveHash.startsWith('#sync=') ? preserveHash : '';
  return `${path}${search ? `?${search}` : ''}${safeHash}`;
}
