import { largeCover } from '../lib/gameArt';
import { formatHoursCompact, getTranslations, type Language } from '../lib/i18n';
import type { RankedGame } from '../lib/ranking';
import type { CatalogGame, UserState } from '../types/catalog';

interface PodiumProps {
  games: RankedGame[];
  userState: UserState;
  lang: Language;
  onOpenDetails: (game: CatalogGame, rank: number) => void;
}

/** Os três primeiros do ranking, com a arte em destaque. */
export function Podium({ games, userState, lang, onOpenDetails }: PodiumProps) {
  const t = getTranslations(lang);

  return (
    <ol className="podium">
      {games.map(({ game, rank }) => {
        const cover = largeCover(game.coverUrl);
        const status = userState.entries[game.id]?.status;
        const facts = [
          game.scores.criticPlatform ?? game.scores.userPlatform,
          game.year,
          game.mainHours !== null ? formatHoursCompact(game.mainHours, lang) : null,
          userState.library?.[game.id] ? t.owned.toLowerCase() : null,
        ].filter(Boolean);
        return (
          <li key={game.id} className="podium-place">
            <button type="button" onClick={() => onOpenDetails(game, rank)}>
              {cover && <img src={cover} alt="" loading="lazy" referrerPolicy="no-referrer" />}
              <span className="podium-shade" aria-hidden="true" />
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
}
