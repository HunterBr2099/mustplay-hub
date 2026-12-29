import type { ReleaseItem } from '../components/ReleasesView';

/** Janela máxima (em dias) para destacar um jogo já lançado como lançamento recente. */
export const MAX_RECENT_RELEASE_DAYS = 365;

export interface ReleaseClassification {
  effectiveKind: 'released' | 'upcoming';
  isToday: boolean;
  ageDays: number | null;
  daysUntil: number | null;
  launchedYear: number | null;
  isCurrentYear: boolean;
  isWithinOneYear: boolean;
}

function toLocalMidnight(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseIsoLocalDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]) - 1;
  const day = Number(m[3]);
  const parsed = new Date(year, month, day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

function extractYearFromLabels(...labels: Array<string | null | undefined>): number | null {
  for (const raw of labels) {
    if (!raw) continue;
    const m = raw.match(/\b(19|20)\d{2}\b/);
    if (m) return Number(m[0]);
  }
  return null;
}

/**
 * Classifica um item do radar dinamicamente contra a data atual.
 * - Qualquer data <= hoje vira `released` (mesmo que o JSON ainda marque `upcoming`).
 * - `isWithinOneYear` só é verdadeiro quando o lançamento ocorreu há no máximo 365 dias.
 */
export function classifyRelease(
  item: Pick<ReleaseItem, 'kind' | 'releaseDate' | 'releaseLabelPt' | 'releaseLabelEn'>,
  now: Date = new Date(),
): ReleaseClassification {
  const today = toLocalMidnight(now);
  const currentYear = today.getFullYear();
  const target = parseIsoLocalDate(item.releaseDate);

  if (target) {
    const diffDays = Math.round((target.getTime() - today.getTime()) / 86_400_000);
    if (diffDays > 0) {
      return {
        effectiveKind: 'upcoming',
        isToday: false,
        ageDays: null,
        daysUntil: diffDays,
        launchedYear: target.getFullYear(),
        isCurrentYear: target.getFullYear() === currentYear,
        isWithinOneYear: false,
      };
    }

    const ageDays = Math.abs(diffDays);
    const launchedYear = target.getFullYear();
    return {
      effectiveKind: 'released',
      isToday: diffDays === 0,
      ageDays,
      daysUntil: null,
      launchedYear,
      isCurrentYear: launchedYear === currentYear,
      isWithinOneYear: ageDays <= MAX_RECENT_RELEASE_DAYS,
    };
  }

  const labelYear = extractYearFromLabels(item.releaseLabelPt, item.releaseLabelEn);
  if (item.kind === 'recent') {
    const isCurrentYear = labelYear === currentYear;
    return {
      effectiveKind: 'released',
      isToday: false,
      ageDays: null,
      daysUntil: null,
      launchedYear: labelYear,
      isCurrentYear,
      isWithinOneYear: isCurrentYear,
    };
  }

  return {
    effectiveKind: 'upcoming',
    isToday: false,
    ageDays: null,
    daysUntil: null,
    launchedYear: labelYear,
    isCurrentYear: labelYear === currentYear,
    isWithinOneYear: false,
  };
}

/**
 * Mantém no radar ativo todos os jogos futuros e apenas os já lançados há até 1 ano
 * (jogos salvos na mira do usuário nunca são ocultados silenciosamente).
 */
export function isEligibleForRadar(
  item: Pick<ReleaseItem, 'kind' | 'releaseDate' | 'releaseLabelPt' | 'releaseLabelEn'>,
  isWatchlisted: boolean,
  now: Date = new Date(),
): boolean {
  if (isWatchlisted) return true;
  const cls = classifyRelease(item, now);
  return cls.effectiveKind === 'upcoming' || cls.isWithinOneYear;
}

/** Indica se um jogo do catálogo principal foi lançado no ano civil atual (dentro da janela de 1 ano). */
export function isCurrentYearCatalogGame(year: number | null | undefined, now: Date = new Date()): boolean {
  return typeof year === 'number' && year === now.getFullYear();
}

/** Ordena jogos já lançados do mais recente para o mais antigo (desempate por Metascore). */
export function sortReleasedItems(items: ReleaseItem[]): ReleaseItem[] {
  return [...items].sort((a, b) => {
    const da = a.releaseDate ?? '';
    const db = b.releaseDate ?? '';
    if (da !== db) return db.localeCompare(da);
    return (b.metascore ?? -1) - (a.metascore ?? -1) || a.title.localeCompare(b.title);
  });
}

/** Ordena próximos lançamentos: datas confirmadas mais próximas primeiro, depois Steam Wishlist, depois TBA. */
export function sortUpcomingItems(items: ReleaseItem[]): ReleaseItem[] {
  return [...items].sort((a, b) => {
    const hasA = Boolean(a.releaseDate);
    const hasB = Boolean(b.releaseDate);
    if (hasA && hasB) {
      if (a.releaseDate !== b.releaseDate) return a.releaseDate!.localeCompare(b.releaseDate!);
    } else if (hasA !== hasB) {
      return hasA ? -1 : 1;
    }
    const wa = a.wishlistRank ?? 9999;
    const wb = b.wishlistRank ?? 9999;
    if (wa !== wb) return wa - wb;
    return a.title.localeCompare(b.title);
  });
}
