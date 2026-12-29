import { memo, useRef } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { largeCover } from '../lib/gameArt';
import { formatHoursCompact, getTranslations, type Language } from '../lib/i18n';
import { useFlipList, usePointerGlow } from '../lib/motion';
import type { RankedGame } from '../lib/ranking';
import { isCurrentYearCatalogGame } from '../lib/releases';
import type { CatalogGame, UserState } from '../types/catalog';

interface PodiumProps {
  games: RankedGame[];
  userState: UserState;
  lang: Language;
  onOpenDetails: (game: CatalogGame, rank: number) => void;
}

/** Os três primeiros do ranking, com arte em destaque, FLIP espacial e inclinação sutil. */
export const Podium = memo(function Podium({ games, userState, lang, onOpenDetails }: PodiumProps) {
  const t = getTranslations(lang);
  const listRef = useRef<HTMLOListElement | null>(null);
  const glow = usePointerGlow(2.6);
  const orderKey = games.map((g) => `${g.game.id}:${g.rank}`).join('|');
  useFlipList(listRef, [orderKey], 3);

  return (
    <ol ref={listRef} className="podium" onPointerMove={glow.onPointerMove} onPointerLeave={glow.onPointerLeave}>
      {games.map(({ game, rank }, idx) => {
        const cover = largeCover(game.coverUrl);
        const status = userState.entries[game.id]?.status;
        const facts = [
          game.scores.criticPlatform ?? game.scores.userPlatform,
          game.year,
          game.mainHours !== null ? formatHoursCompact(game.mainHours, lang) : null,
          userState.library?.[game.id] ? t.owned.toLowerCase() : null,
        ].filter(Boolean);
        return (
          <li key={game.id} className="podium-place" data-flip-id={game.id}>
            <button type="button" data-glow-card data-tilt-card onClick={() => onOpenDetails(game, rank)}>
              {cover && (
                <img
                  src={cover}
                  alt=""
                  loading="eager"
                  fetchPriority={idx === 0 ? 'high' : 'auto'}
                  decoding="async"
                  referrerPolicy="no-referrer"
                />
              )}
              <span className="podium-shade" aria-hidden="true" />
              <span className="podium-glow" aria-hidden="true" />
              {isCurrentYearCatalogGame(game.year) && game.year && (
                <span className="podium-new">
                  <CheckCircle2 size={12} aria-hidden="true" />
                  {t.catalogReleasedYear(game.year)}
                </span>
              )}
              {(status === 'completed' || status === 'playing') && (
                <span className="podium-status">{status === 'completed' ? t.btnCompleted : t.btnPlaying}</span>
              )}
              <span className="podium-caption">
                <span className="podium-rank display">{rank}</span>
                <span className="podium-text">
                  <strong>{game.title}</strong>
                  <span>{facts.join(', ')}</span>
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
});
