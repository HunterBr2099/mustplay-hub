import { Star, Trophy } from 'lucide-react';
import { getAwardsForGame, getNominationsForGame, translateAwardCategory, type AwardItem } from '../lib/awards';
import type { Language } from '../lib/i18n';

interface GameAwardsDetailsProps {
  title: string;
  catalogId?: string | null;
  lang: Language;
  compact?: boolean;
  mediaKind?: 'game' | 'dlc' | 'movie' | 'series' | 'anime' | 'book' | 'comic' | 'manga' | 'other';
}

function isAdaptationCategory(category: string): boolean {
  const low = category.toLowerCase();
  return low.includes('adaptation') || low.includes('adapta');
}

function matchesMediaKind(item: AwardItem, mediaKind?: GameAwardsDetailsProps['mediaKind']): boolean {
  if (!mediaKind || mediaKind === 'game' || mediaKind === 'dlc') {
    return !isAdaptationCategory(item.category);
  }
  if (mediaKind === 'series' || mediaKind === 'movie' || mediaKind === 'anime') {
    return isAdaptationCategory(item.category);
  }
  return false;
}

function dedupeAwards(items: AwardItem[]): AwardItem[] {
  const seen = new Set<string>();
  const out: AwardItem[] = [];
  for (const it of items) {
    const k = `${it.eventId}:${it.year}:${it.category.toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(it);
  }
  return out.sort((a, b) => {
    if (a.isGoty !== b.isGoty) return a.isGoty ? -1 : 1;
    if (a.year !== b.year) return b.year - a.year;
    return a.eventName.localeCompare(b.eventName);
  });
}

export function GameAwardsDetails({ title, catalogId, lang, compact = false, mediaKind }: GameAwardsDetailsProps) {
  const isEn = lang === 'en';
  const wins = dedupeAwards(getAwardsForGame(title, catalogId).filter((a) => matchesMediaKind(a, mediaKind)));
  const winKeys = new Set(wins.map((w) => `${w.eventId}:${w.year}:${w.category.toLowerCase()}`));
  const noms = dedupeAwards(getNominationsForGame(title, catalogId).filter((a) => matchesMediaKind(a, mediaKind))).filter(
    (n) => !winKeys.has(`${n.eventId}:${n.year}:${n.category.toLowerCase()}`),
  );

  if (wins.length === 0 && noms.length === 0) return null;

  const summaryParts: string[] = [];
  if (wins.length > 0) {
    summaryParts.push(
      isEn
        ? `${wins.length} ${wins.length === 1 ? 'win' : 'wins'}`
        : `${wins.length} ${wins.length === 1 ? 'prêmio ganho' : 'prêmios ganhos'}`,
    );
  }
  if (noms.length > 0) {
    summaryParts.push(
      isEn
        ? `${noms.length} ${noms.length === 1 ? 'nomination' : 'nominations'}`
        : `${noms.length} ${noms.length === 1 ? 'indicação' : 'indicações'}`,
    );
  }

  return (
    <details className={`game-awards-details ${compact ? 'is-compact' : ''}`} open={!compact && wins.length + noms.length <= 6}>
      <summary className="game-awards-summary">
        <Trophy size={13} aria-hidden="true" />
        <span>
          {isEn ? 'Awards & Nominations' : 'Premiações e Indicações'}:{' '}
          <strong>{summaryParts.join(' · ')}</strong>
        </span>
      </summary>

      <div className="game-awards-columns">
        {wins.length > 0 && (
          <div className="game-awards-group">
            <div className="game-awards-group-title is-win">
              <Trophy size={12} aria-hidden="true" />
              {isEn ? `Won (${wins.length})` : `Ganhou (${wins.length})`}
            </div>
            <ul className="game-awards-list">
              {wins.map((w) => (
                <li key={`win-${w.id}`} className={w.isGoty ? 'is-goty-item' : ''}>
                  <strong>{translateAwardCategory(w.category, lang)}</strong>
                  <span>
                    {w.eventName} · {w.year}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {noms.length > 0 && (
          <div className="game-awards-group">
            <div className="game-awards-group-title is-nom">
              <Star size={12} aria-hidden="true" />
              {isEn ? `Nominated (${noms.length})` : `Indicado (${noms.length})`}
            </div>
            <ul className="game-awards-list">
              {noms.map((n) => (
                <li key={`nom-${n.id}`}>
                  <strong>{translateAwardCategory(n.category, lang)}</strong>
                  <span>
                    {n.eventName} · {n.year}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}
