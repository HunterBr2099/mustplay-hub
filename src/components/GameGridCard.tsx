import { useState, type CSSProperties } from 'react';
import { Check, Clock, EyeOff, Gamepad2, Info, Sparkles } from 'lucide-react';
import { formatGenres } from '../lib/genres';
import { getTranslations, type Language } from '../lib/i18n';
import type { CatalogGame, GameStatus, LibraryEntry, RankingMode, UserGameEntry } from '../types/catalog';

interface GameGridCardProps {
  game: CatalogGame;
  rank: number;
  rankingMode: RankingMode;
  lang: Language;
  entry?: UserGameEntry;
  owned?: LibraryEntry;
  /** Cor própria do jogo; sem ela, vale o destaque do site. */
  tone?: string;
  onSetStatus: (gameId: string, status: GameStatus) => void;
  onOpenDetails: (game: CatalogGame, rank: number) => void;
}

export function GameGridCard({
  game,
  rank,
  rankingMode,
  lang,
  entry,
  owned,
  tone,
  onSetStatus,
  onOpenDetails,
}: GameGridCardProps) {
  const t = getTranslations(lang);
  const status: GameStatus = entry?.status ?? 'unplayed';
  const primaryEdition = game.editions[0];
  const [imgSrc, setImgSrc] = useState<string | null>(primaryEdition?.coverUrl || game.coverUrl || null);

  const toggleStatus = (target: GameStatus) => {
    onSetStatus(game.id, status === target ? 'unplayed' : target);
  };

  const mainTime = primaryEdition?.hltb?.main && primaryEdition.hltb.main !== '--'
    ? primaryEdition.hltb.main
    : game.mainHours
      ? `${Math.round(game.mainHours)} h`
      : null;

  return (
    <article
      id={`game-${game.id}`}
      className={`grid-card is-${status}`}
      style={tone ? ({ '--tone': tone } as CSSProperties) : undefined}
    >
      <button
        type="button"
        className="grid-cover-btn"
        onClick={() => onOpenDetails(game, rank)}
        aria-label={`${game.title} - ${lang === 'en' ? 'View details' : 'Ver detalhes'}`}
      >
        <div className="grid-cover-frame">
          {imgSrc ? (
            <>
              <img
                className="cover-backdrop"
                aria-hidden="true"
                loading="lazy"
                referrerPolicy="no-referrer"
                src={imgSrc}
                alt=""
              />
              <img
                className="edition-cover"
                loading="lazy"
                referrerPolicy="no-referrer"
                src={imgSrc}
                alt={primaryEdition?.coverAlt || `Capa de ${game.title}`}
                onError={() => {
                  if (imgSrc && game.coverUrl && imgSrc !== game.coverUrl) {
                    setImgSrc(game.coverUrl);
                  } else {
                    setImgSrc(null);
                  }
                }}
              />
            </>
          ) : (
            <div className="cover-placeholder">{lang === 'en' ? 'No cover' : 'Sem capa'}</div>
          )}
        </div>
        <span className="grid-rank-badge display">{rank}</span>
        {game.hasRecomp && (
          <span className="grid-recomp-badge" title="Recomp/Decomp PC">
            <Sparkles size={11} /> PC
          </span>
        )}
      </button>

      <div className="grid-card-body">
        <button
          type="button"
          className="grid-title-btn"
          onClick={() => onOpenDetails(game, rank)}
        >
          <h3 className="grid-title">
            {game.title} {game.year ? <span className="grid-year">({game.year})</span> : null}
          </h3>
        </button>

        <div className="grid-meta">
          <span>{game.developer || formatGenres(game.genre, lang)}</span>
          {mainTime && (
            <span className="grid-time">
              <Clock size={11} /> {mainTime}
            </span>
          )}
        </div>

        <div className="grid-scores">
          {game.scores.combinedScore !== null && (
            <span
              className="badge badge-combined"
              data-active={rankingMode === 'combined'}
            >
              {game.scores.combinedScore.toFixed(1)}
            </span>
          )}
          {game.scores.metascore !== null && (
            <span
              className="badge badge-meta"
              data-active={rankingMode === 'critics'}
            >
              {game.scores.metascore}
            </span>
          )}
          {game.scores.userScore !== null && (
            <span
              className="badge badge-user"
              data-active={rankingMode === 'users'}
            >
              {game.scores.userScore.toFixed(1)}
            </span>
          )}
          {owned && (
            <span className="badge" title={t.ownedOnSteam(owned.hours)}>
              {t.owned}
            </span>
          )}
          {game.ptBr && (
            <span className="badge badge-ptbr">PT-BR</span>
          )}
          {entry?.personalRating ? (
            <span className="badge badge-combined" title={entry.personalNote || (lang === 'en' ? 'My rating' : 'Minha nota')}>
              ★ {entry.personalRating}/10
            </span>
          ) : null}
        </div>

        <div className="grid-actions">
          <button
            type="button"
            className={`btn btn-sm ${status === 'completed' ? 'btn-success-active' : ''}`}
            onClick={() => toggleStatus('completed')}
            title={status === 'completed' ? t.btnCompleted : t.btnMarkCompleted}
          >
            <Check size={13} />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${status === 'playing' ? 'btn-blue-active' : ''}`}
            onClick={() => toggleStatus('playing')}
            title={t.btnPlaying}
          >
            <Gamepad2 size={13} />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${status === 'hidden' ? 'btn-danger-active' : ''}`}
            onClick={() => toggleStatus('hidden')}
            title={status === 'hidden' ? t.btnHidden : t.btnHide}
          >
            <EyeOff size={13} />
          </button>
          <button
            type="button"
            className="btn btn-sm grid-details-btn"
            onClick={() => onOpenDetails(game, rank)}
          >
            <Info size={13} />
            {lang === 'en' ? 'Details' : 'Detalhes'}
          </button>
        </div>
      </div>
      <span
        className="time-line"
        style={{ '--hours': Math.min(100, game.mainHours ?? 0) } as CSSProperties}
        aria-hidden="true"
      />
    </article>
  );
}
